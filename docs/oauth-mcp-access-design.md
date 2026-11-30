# MCP OAuth 接入设计方案

> 版本：v2.2（定稿）
> 范围：`ai-shop`（商城，OAuth 授权服务器）+ `ai-shop-mcp`（OAuth 客户端）两个项目，完整 OAuth。

## 1. 背景与目标

将 `ai-shop-mcp` 对商城的访问，从「复用浏览器 `sessionId` Cookie + 共享凭证 `x-mcp-auth-token`」改为标准的 OAuth 授权码 + PKCE 流程，建立「最小权限、可隔离、可撤销」的授权边界。

明确排除：移动端适配、真实支付/物流/退款/售后、浏览器端 OAuth（仅服务端 MCP 场景）。

## 2. 决策汇总

| 项 | 结论 |
| --- | --- |
| 协议 | 授权码 + PKCE(S256)；`state` 由 MCP 回调端点校验 |
| client 粒度 | **实例级**：每个部署实例独立 `client_id` + `client_secret` + `redirect_uri` |
| client 登记 | 一次性 enrollment code 受保护登记；只有具备实例登记权限的用户可申请 code |
| 管理权限 | 服务端配置管理用户 ID 白名单，控制 enrollment code 申请与实例整体禁用；未配置或用户不在白名单时拒绝，不新增角色系统 |
| client 认证 | confidential client，`client_secret_basic` + 保留 PKCE |
| scope | 5 项白名单，大小写敏感、按集合比较；`allowed_scopes` 由商城决定；refresh 不扩权 |
| token 存储 | 只存哈希，明文仅签发时返回一次 |
| token 有效期 | access 1 小时；refresh 30 天 family 绝对期限（不随刷新顺延）；refresh 轮换 |
| 复用授权 | 同 client + user + scope 集合精确匹配时跳过确认页；scope 变化→新授权代次 |
| C 资格 | 报价时计算、下单事务再验证并核销；合法 token 才构成 MCP 来源 |
| 撤销 | 三类主体，原子撤销 |
| MCP 端 | 授权码 + 302 重定向回 MCP；token 内存 + sessionId 隔离 + single-flight；Bearer 不回退 Cookie |
| 建单同意 | `isAuthorized` 只能由用户在商城页面显式操作，不通过 OAuth scope 授予 |

## 3. 验收标准（AC）

- **AC-001** 实例只能通过一次性 enrollment code 受保护登记；未登记或 code 已用/过期无法获得 client 身份；申请 code 须校验商城登录身份及服务端管理用户 ID 白名单，白名单未配置或当前用户不在其中时拒绝。普通用户仅能对已登记实例授权；`allowed_scopes` 由商城决定。
- **AC-002** 授权入口未登录跳登录，无账号可注册后继续授权；无开放重定向。
- **AC-003** 授权请求带 `state` + `code_challenge`；商城回调原样返回 `state`，MCP 回调端点校验 `state` 匹配后才换 token；商城 token 端点校验 code / client_id / redirect_uri / PKCE。
- **AC-004** 登录后展示请求 scope 需明确同意；同 client + user + scope 集合精确匹配时跳过确认页；同一 `(client_id, userid)` 最多一个当前授权代次，同 scope 并发授权复用当前代次。
- **AC-005** 授权码一次性、短时（10 分钟）、绑定 `authorization_id`；重复使用报错。
- **AC-006** 换 token 响应只返回明文 access/refresh + `token_type` / `expires_in` / `scope`，不返回哈希。
- **AC-007** access 1 小时；refresh 30 天 family 绝对期限；刷新返回新 access + 新 refresh，旧 refresh 立即作废；消费与写入同事务；检测已消费 refresh 重放则撤销整个 family。
- **AC-008** 资源接口按 scope 校验，越权返回 403；scope 校验与资源所有权校验同时成立。
- **AC-009** 有 `Authorization: Bearer` 时只用 Bearer，无效返回 401 且不回退 Cookie；MCP 调用的 API 禁止依赖浏览器 session。
- **AC-010** 撤销分三类，范围收紧（见下表）；撤销完成后新认证请求必须拒绝；不承诺撤销能撤回已发生的业务操作。
- **AC-011** 全流程 MCP 接触不到商城 `ai_shop_session` Cookie。
- **AC-012** 持有有效、未撤销、绑定已登记实例、具备操作 scope 的 access_token 才构成 MCP 来源；C 资格报价时计算、下单事务再验证并核销。
- **AC-013** DB 只存 token / 授权码 / client_secret 哈希，不存明文。
- **AC-014** MCP token 存内存按 sessionId 隔离，单 session 刷新 single-flight，重启需重新授权。
- **AC-015** `redirect_uri` 只允许 HTTPS（本地开发单独规则），禁止通配符/片段/用户名密码；授权请求的地址须与登记值精确匹配，并绑定授权码；换码时须与授权码绑定值一致。刷新校验客户端身份及 refresh_token 归属，不要求携带 `redirect_uri`；不得向未登记地址重定向。
- **AC-016** token / 授权码 / enrollment 响应 `Cache-Control: no-store`；认证失败用 OAuth 规范错误字段；code/state/verifier/token/secret 不进日志；授权、token、撤销接口限流；授权拒绝也回调 MCP 带 `error` + `state`。
- **AC-017** AI 下单同意（`isAuthorized`）只能由用户在商城页面显式操作；MCP `shop_authorize` 工具废弃或改为引导。
- **AC-018** 换码、刷新、实例自撤均认证 client；code/refresh/撤销目标必须属于认证得到的 client，不轻信请求自报 `client_id`；refresh 不得扩大原 scope 且绑定原 client；资源认证只接受 `token_type=ACCESS`，refresh 不能作为资源访问凭证；scope 大小写敏感，精确匹配白名单。

### AC-010 撤销范围

| 操作 | 失效范围 |
| --- | --- |
| 用户撤销实例授权 | 该用户与该实例之间的全部授权代次及凭证 |
| 实例自撤 | 该实例拥有的指定 token family 或授权，不跨 client |
| 整体禁用实例 | 该实例全部用户的授权及凭证 |

## 4. 数据模型

```text
mcp_clients                  -- 实例级 client
  client_id PK, owner_userid, name, client_secret_hash,
  redirect_uri, allowed_scopes, created_at, revoked_at

oauth_enrollment_codes       -- 一次性 enrollment code
  code_hash PK, userid, expires_at, consumed_at, created_at

oauth_authorizations         -- 授权代次
  authorization_id PK, client_id, userid, scopes,
  created_at, revoked_at, superseded_at
  -- 同一 (client_id, userid) 最多一个当前代次，由数据库约束保证

oauth_authorization_codes    -- 授权码（去冗余）
  code_hash PK, authorization_id, code_challenge,
  redirect_uri, expires_at, consumed_at

oauth_tokens                 -- access/refresh（含 family）
  token_hash PK, token_type, family_id, authorization_id,
  userid, client_id, scopes, expires_at,
  consumed_at, replaced_by_token_hash, revoked_at, created_at
```

- 授权码只存 `authorization_id`，其余事实从授权记录推导，换码时事务内校验一致。
- family 撤销 = 按 `family_id` 批量置 `revoked_at`；family 绝对过期 = refresh 的 `expires_at` 固定为 family 创建时 + 30 天，刷新不顺延。
- 授权代次唯一性由数据库约束 + application 在事务内锁定同一对象保证，不依赖「先查后插」。

## 5. scope → 接口映射

| scope | 方法 + 路径 | 说明 |
| --- | --- | --- |
| `catalog:read` | `POST /api/v1/assistant/search` | 商品检索 |
| `reviews:read` | `GET /api/v1/products/reviews` | 评论读取 |
| `cart:write` | `POST /api/v1/assistant/cart/reconcile`、`POST /api/v1/assistant/cart/quote` | 加购与报价 |
| `order:create` | `POST /api/v1/assistant/order` | 下单（不绕过 isAuthorized/报价版本/幂等/任务绑定） |
| `payment_link:create` | `POST /api/v1/assistant/payment-links` | 仅创建，校验用户/任务归属 |

## 6. 关键流程与语义

- **管理权限**：enrollment code 申请与实例整体禁用均须校验商城登录身份、服务端管理用户 ID 白名单及 CSRF；白名单未配置或当前用户不在其中时拒绝。白名单仅由服务端配置读取，不接受请求自报；`isAuthorized` 与 `owner_userid` 均不授予管理权限。普通用户仍可撤销自身授权，实例仍可通过客户端认证撤销自身指定 token family 或授权，不受管理白名单限制。
- **enrollment**：通过管理权限校验的用户在商城申请一次性 code → MCP 携带 code + 自身 `redirect_uri` 调 enrollment 端点 → 商城校验 code 未用未过期 → 生成 `client_id` + `client_secret`（secret 仅返回一次）→ 标记 code 已用；client 绑定申请 code 的用户。
- **授权码流程**：MCP 生成 `code_verifier`/`code_challenge` + `state` → 用户浏览器打开授权 URL → 登录/注册 → 确认 scope → 商城签发一次性授权码并 302 回调 → MCP 回调端点校验 `state` → 用 code + verifier 换 token。
- **refresh 轮换**：旧 refresh 消费与写新 token 同一事务；刷新与 family 撤销锁定同一锚点；刷新写入前复查 family 状态；重放检测的撤销先提交成功再返回错误。
- **Bearer 优先级**：有 Bearer 只用 Bearer；无效 Bearer 返回 401，不回退 Cookie。
- **scope 规范化**：排序、去重、大小写敏感、序列化格式统一，保证「集合精确匹配」稳定。

## 7. 影响面

`ai-shop`：迁移 5 张表（含 enrollment）+ 同步 ddl/dml；新增 oauth repository + application 用例 + `/api/oauth/*` 端点 + enrollment 端点 + 授权页/权限确认页；`lib/auth` 新增 Bearer→context 适配器；移除 `isMcpAuthorized`。

`ai-shop-mcp`：新增 OAuth client（PKCE、授权 URL、回调端点、token 换取/刷新、single-flight、内存存储）；`ShopService` 从 Cookie 改 Bearer；废弃 `shop_authorize`、改造 `shop_login`；移除 `getCookie` 与 cookie 存储。

## 8. 规则变更记录

已在 `rules/security.md` 完成（含两轮修订）：

**第一轮（方案沉淀）**
- §1 密钥清单移除 `MCP_AUTH_TOKEN`；
- §3 可信来源「MCP 凭证」→「OAuth 访问令牌」；
- §4 重写为「外部 MCP 客户端访问授权（OAuth）」；
- §5 C 资格来源改为 OAuth access_token 判定，并补报价/下单语义；
- 结构检查 `client_secret` 常数时间比较。

**第二轮（审查补正 8 处）**
- §3 补「OAuth consent 不替代 AI 下单同意；`isAuthorized` 只能商城界面显式操作，客户端不得设置」；
- §4 修正 `redirect_uri` 校验步骤，刷新不要求携带 `redirect_uri`；
- §4 精确「实例发起的撤销」须认证 client，并校验授权码/refresh/撤销目标归属；
- §4 明确共享接口 Bearer/Cookie 边界：有 Bearer 只用 Bearer、无效不回退 Cookie；
- §4 精确三类撤销主体的认证方式与影响范围；
- §4 收紧 Bearer 证明范围：不视为实际进程/主机身份证明；
- §7 区分普通业务接口与 OAuth 协议端点的错误契约；
- 结构检查同步 OAuth 协议端点错误契约。

## 9. 实现顺序

1. 规则调整（`security.md` §4）—— 已完成，需有权人员确认；
2. 文档存档（本文档）；
3. 数据模型与迁移（5 张表）；
4. 商城 OAuth 端点（enrollment / authorize / token / revoke + 授权页）；
5. MCP 客户端改造（OAuth client + Bearer 调用）。
