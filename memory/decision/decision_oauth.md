# 决策记录：外部 MCP 的 OAuth 实现

## 标题

实例登记、用户 scope 授权、授权码换取令牌、轮换与撤销

## 日期

2026-11-30

## 版本号

v1

## 背景

外部 MCP 部署实例需要独立客户端身份，并代表已授权用户调用商城能力。商城网页登录与 MCP 访问分离：浏览器继续使用服务端 session，外部实例使用 OAuth access_token；OAuth consent 不替代 AI 自助下单业务同意。

本记录描述当前仓库的商城端实现，不代表外部 MCP 客户端已完成改造，也不表示 `lib/mcp/` 已部署为远程 MCP 服务。

## 决定

### 实例登记

- 管理员由服务端 `OAUTH_ADMIN_USERIDS` 逗号分隔用户 ID 白名单决定；缺省拒绝登记管理操作。
- `POST /api/oauth/enroll` 使用浏览器 session、管理员校验及来源检查申请一次性 enrollment code，有效期 10 分钟。
- 申请在用户行锁内查询数据库计数，每用户最近 60 秒最多 5 次，超限返回 429、`RATE_LIMITED`，不限于进程内状态。
- `POST /api/oauth/enroll/client` 接收 JSON `code`、`name`、`redirect_uri`，在事务内消费 code 并创建实例，返回 `client_id`、`client_secret`。secret 明文仅签发时返回，数据库存 SHA-256 哈希。
- 实例 `allowed_scopes` 由商城设置为五项白名单，客户端不能自行指定。回调地址最长 500，禁止用户名密码和片段；生产仅 HTTPS，非生产额外允许 localhost、127.0.0.1 的 HTTP。

### 用户授权与 scope

- `/oauth/authorize` 接收 `client_id`、精确匹配登记值的 `redirect_uri`、`response_type=code`、`scope`、`state`、`code_challenge`、`code_challenge_method=S256`。
- 未登录跳转商城登录；已登录读取该用户对该实例的当前授权，展示权限含义和已有授权状态。未知 scope 拒绝，不静默丢弃。
- scope 大小写敏感、按去重排序后的集合比较：`catalog:read`、`reviews:read`、`cart:write`、`order:create`、`payment_link:create`。
- 需要同意时表单提交 `POST /api/oauth/authorize`。入口检查会话与来源，验证客户端和回调目标后才允许重定向；拒绝回调使用 URL.searchParams 保留原查询参数。
- 已有授权覆盖本次请求时可自动签发授权码，但在客户端行锁内再次检查授权仍然存在并覆盖请求，避免使用撤销前的页面状态恢复授权。
- 当前授权覆盖本次 scope 时沿用授权代次；本次授权码另存请求 scope，权限子集不会替换原授权或使已有令牌失效。需要当前授权未覆盖的权限时创建新代次并将旧代次标为 superseded。
- 授权码有效期 10 分钟，一次性使用，绑定授权代次、PKCE challenge、回调地址和本次 scope。`state` 由商城原样返回；回调客户端负责校验它与发起请求的一次性绑定及过期情况，本仓库没有实现该客户端逻辑。

### 换码、令牌与刷新

- `POST /api/oauth/token` 使用 `client_secret_basic` 认证 confidential client；接受 `application/x-www-form-urlencoded`，同时兼容 JSON。
- `authorization_code` 换码要求 `code`、`code_verifier`、`redirect_uri`，校验客户端归属、回调精确匹配、S256、授权及有效期；消费授权码与写入令牌在同一事务完成。
- access_token、refresh_token 均为 32 字节随机数的 base64url 值，服务端只存 SHA-256 哈希。响应返回 `access_token`、`token_type=Bearer`、`expires_in`、`scope`、`refresh_token`，设置 `Cache-Control: no-store`。
- access_token 有效期 1 小时；refresh_token family 从首次签发起绝对有效 30 天，刷新不顺延。
- 刷新要求客户端认证及该客户端所属 REFRESH token；消费旧 refresh 与签发新令牌在同一事务。新令牌沿用旧 refresh 的 scope，校验其仍被有效授权覆盖，不扩大权限。
- 检测到已消费 refresh 重放或并发消费失败时，单独提交整个 family 的撤销，再返回 `invalid_grant`，避免错误回滚掉撤销。刷新响应丢失需重新授权，不盲目重放刷新。

### 资源访问与业务权限

| 入口 | 必需 scope |
| --- | --- |
| `POST /api/v1/assistant/search` | `catalog:read` |
| `GET /api/v1/products/reviews` | `reviews:read` |
| `POST /api/v1/assistant/cart/reconcile` | `cart:write` |
| `POST /api/v1/assistant/cart/quote` | `cart:write` |
| `POST /api/v1/assistant/order` | `order:create` |
| `POST /api/v1/assistant/payment-links` | `payment_link:create` |

- Bearer scheme 大小写不敏感。携带 Bearer 时只验证该凭证，空值或无效返回 401、scope 不足返回 403，不回退 Cookie；无 Bearer 时，共享交易入口接受商城 session，搜索和评论入口保持公开。
- 资源凭证必须为数据库记录类型 ACCESS，且未过期、未撤销，关联授权未撤销或被替代，客户端未禁用；REFRESH 不能访问资源。
- 从令牌记录构造可信 userid，仍复用 application 用例与资源归属、建单同意等业务校验。通过 scope 验证的外部请求向报价、下单用例传入 `mcpAuthorized`；不接受客户端自报用户或优惠资格。
- access_token 证明商城签发的客户端关联、用户和权限范围，不证明实际调用主机身份；未列入表格的入口不能据此推断已支持 OAuth。

### 撤销、并发与来源检查

- `POST /api/oauth/revoke` 接受 JSON 或表单。浏览器分支使用 session、来源检查和 `client_id`，只撤销当前用户对该实例的当前授权及其授权码、令牌。
- 实例分支使用 Basic 客户端认证及 `token`，服务端按 token 哈希核实客户端归属，撤销对应授权及其全部令牌、授权码；不是仅撤销单个 token。未知 token 返回成功，其他客户端的 token 被拒绝。
- `POST /api/oauth/admin/disable-client` 使用管理员 session、来源检查和 `client_id` 禁用实例；资源查询与后续客户端认证检查禁用状态。
- 授权创建、替换、用户撤销、实例撤销先锁定同一客户端行，再读写授权和相关记录，包含首次授权没有当前记录的场景。唯一约束 `(client_id, userid, is_current)` 保证每对主体只有一份当前授权。
- OAuth Cookie 变更入口共用 `isSameOrigin()`：拒绝 `Sec-Fetch-Site: cross-site`；有 Origin 时比较其 host 与请求 Host，无 Origin 时当前实现允许通过。这是实际实现范围，不等同于一次性 CSRF token。
- 用户撤销不影响其他用户、实例或商城会话；实例禁用影响该实例全部用户的访问。

### 落位与交付状态

- HTTP 入口在 `app/api/oauth/`，同意页面在 `app/oauth/authorize/`；用例在 `lib/application/oauth/`，scope 规则在 `lib/domain/oauth/`，持久化端口与 SQL 实现在对应 OAuth repository 文件。
- `lib/auth/oauth-server.ts` 负责 Basic/Bearer 解析与共享入口身份构造；`lib/composition.ts` 组装依赖；协议错误通过 `lib/http/errors.ts` 返回。
- 表结构涉及 `mcp_clients`、`oauth_enrollment_codes`、`oauth_authorizations`、`oauth_authorization_codes`、`oauth_tokens`；授权码表要求独立的 `scopes JSON NOT NULL` 字段。
- 当前已更新 `db/ddl.sql` 定义，未生成或执行版本化迁移，已有数据库是否具备这些表及字段需另行核对；不在请求时自动补表。
- 前次实现修改的类型检查与 lint 已通过；未运行回归测试、真实数据库并发验证或外部 MCP 端到端验收。本次记忆整理不新增验收结论。

## 变更点

首次记录当前 OAuth 实现，覆盖实例登记、用户授权、独立令牌范围、刷新重放撤销、共享接口 scope、撤销及并发边界，并明确数据库和客户端侧未验证范围。
