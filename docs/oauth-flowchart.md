# OAuth 流程图（ai-shop × ai-shop-mcp）

> 覆盖两个项目：`ai-shop`（商城，OAuth **授权服务器 + 资源服务器**）、`ai-shop-mcp`（MCP，OAuth **客户端**）。
> 协议：授权码（authorization code）+ PKCE(S256) + `client_secret_basic`。详见 [oauth-mcp-access-design.md](./oauth-mcp-access-design.md)。

## 0. 总体架构

```mermaid
flowchart LR
    Agent["AI Agent / 用户"]
    User["用户（浏览器）"]
    MCP["ai-shop-mcp<br/>OAuth 客户端<br/>持有 client_id / client_secret"]
    Shop["ai-shop 商城<br/>授权服务器 + 资源服务器"]
    DB["(oauth_* 表)"]

    Agent -->|"shop_* 工具"| MCP
    MCP -->|"授权码 + PKCE / Bearer access_token"| Shop
    User -->|"浏览器 登录 + 同意 scope"| Shop
    Shop --> DB
```

- `ai-shop-mcp`：负责生成 `code_verifier` / `code_challenge` / `state`、发起授权、回调换 token、内存存储 token、用 `Bearer` 调资源接口。
- `ai-shop`：负责客户端登记（enrollment）、授权码签发、token 签发/刷新/撤销、资源接口 scope 鉴权。

## 1. 实例登记（enrollment）

```mermaid
sequenceDiagram
    autonumber
    participant Admin as 管理员（白名单用户）
    participant Shop as ai-shop 商城
    participant MCP as ai-shop-mcp 实例

    Admin->>Shop: 登录商城，进入 /oauth/enroll
    Shop->>Shop: 校验 isOAuthAdmin 白名单
    Admin->>Shop: POST /api/oauth/enroll（申请一次性 code）
    Shop-->>Admin: {"code"}（10min，60s 内限 5 次）
    Admin->>Shop: POST /api/oauth/enroll/client {"code","name","redirect_uri"}
    Shop->>Shop: 校验 code 未用未过期 → 生成 client_id + client_secret
    Shop-->>Admin: {"client_id","client_secret"}（secret 仅返回一次）
    Admin->>MCP: 配置 SHOP_CLIENT_ID / SHOP_CLIENT_SECRET / SHOP_REDIRECT_URI
```

## 2. 授权码 + PKCE 主流程

```mermaid
sequenceDiagram
    autonumber
    participant A as Agent / 用户
    participant M as ai-shop-mcp（客户端）
    participant B as 浏览器
    participant S as ai-shop 商城（授权服务器）

    A->>M: 调用 shop_login 工具
    M->>M: 生成 code_verifier / code_challenge(S256) / state
    M->>M: 保存 pending：state → (sessionId, code_verifier)
    M-->>A: 返回授权 URL
    A->>B: 打开授权 URL
    B->>S: GET /oauth/authorize?client_id&redirect_uri&scope&state&code_challenge
    S->>S: 校验参数 / 客户端存在 / redirect_uri 精确匹配
    alt 未登录
        S->>B: 302 去登录（returnTo 回授权页）
        B->>B: 登录 / 注册
    end
    S->>S: 查询当前授权代次 (client_id, userid)
    alt 已完全授权（scope 全覆盖）
        S-->>B: 302 回 redirect_uri?code&state（跳过确认）
    else 需要确认
        S-->>B: 展示 scope 确认页
        B->>S: POST /api/oauth/authorize（确认 scope）
        S->>S: 校验 scope 合法性 → 签发一次性授权码 code（10min，绑定授权代次）
        S-->>B: 302 回 redirect_uri?code&state
    end
    Note over B,S: 拒绝授权时回调 redirect_uri?error=access_denied&state
    B->>M: GET /oauth/callback?code&state
    M->>M: 按 state 取回 code_verifier，校验 state 匹配
    M->>S: POST /api/oauth/token（authorization_code + code_verifier + Basic 认证）
    S->>S: 校验 client / code / redirect_uri / PKCE → 消费 code（一次性）
    S-->>M: {access_token, refresh_token, expires_in, scope}
    M->>M: 按 sessionId 内存保存 token（版本快照校验）
    M-->>B: 授权成功
```

## 3. 资源访问（Bearer 鉴权）

```mermaid
flowchart TD
    Start(["资源接口请求"]) --> HasBearer{"携带 Authorization: Bearer?"}
    HasBearer -->|"否"| Cookie["走浏览器会话 Cookie 鉴权"]
    HasBearer -->|"是"| Parse["解析 Bearer token"]
    Parse --> Valid{"token 非空?"}
    Valid -->|"空"| R401["401（不回退 Cookie）"]
    Valid -->|"非空"| Find["按 token hash 查 access_token"]
    Find --> Active{"active 且 token_type=ACCESS?"}
    Active -->|"否"| R401
    Active -->|"是"| Scope{"具备所需 scope?"}
    Scope -->|"否"| R403
    Scope -->|"是"| OK["以 userid + scopes 继续业务"]
```

> 关键语义：**有 Bearer 只用 Bearer，无效返回 401，绝不回退 Cookie**。评论读取为公开读接口（可选 scope：无 Bearer 时公开，有 Bearer 时校验 `reviews:read`）。

## 4. token 刷新（refresh 轮换）

```mermaid
sequenceDiagram
    autonumber
    participant A as Agent / 用户
    participant M as ai-shop-mcp
    participant S as ai-shop 商城

    A->>M: 调用 shop_* 工具
    M->>M: getValidAccessToken()
    alt access_token 有效（>60s 余量）
        M->>A: 使用现有 access_token
    else 过期 / 临近过期
        M->>M: single-flight 并发去重（版本快照校验）
        M->>S: POST /api/oauth/token（refresh_token + Basic 认证）
        S->>S: 校验 client / refresh 归属 / 未消费 / 未过期 / 授权有效
        alt refresh 已消费（重放检测）
            S->>S: 撤销整个 token family
            S-->>M: invalid_grant
        else 正常
            S->>S: 原子消费旧 refresh + 签发新 access/refresh（family 过期不顺延）
            S-->>M: {access_token, refresh_token}
        end
        M->>M: 更新内存 token（版本快照校验，防断线/切换账号误用）
    end
    M->>S: 携带 Bearer access_token 调用资源接口
```

## 5. 撤销（三类主体）

```mermaid
flowchart TD
    R(["POST /api/oauth/revoke"]) --> Auth{"认证方式"}
    Auth -->|"Basic 认证"| Instance["实例自撤"]
    Instance --> Find["按 token hash 查 token"]
    Find --> Belong{"token 属于该 client?"}
    Belong -->|"否"| Err["invalid_grant"]
    Belong -->|"是"| Revoke1["撤销该授权代次 + 全部 token + 授权码"]
    Auth -->|"浏览器 session + CSRF"| User["用户撤销"]
    User --> Revoke2["撤销该用户与该实例之间的全部授权代次及凭证"]

    D(["管理员禁用实例"]) --> IsAdmin{"isAdmin 白名单?"}
    IsAdmin -->|"否"| Forbid["FORBIDDEN"]
    IsAdmin -->|"是"| RevokeClient["revokeClient：该实例全部用户的授权及凭证"]
```

## 附：scope → 接口映射

| scope | 方法 + 路径 | 说明 |
| --- | --- | --- |
| `catalog:read` | `POST /api/v1/assistant/search` | 商品检索 |
| `reviews:read` | `GET /api/v1/products/reviews` | 评论读取（公开读，可选 scope） |
| `cart:write` | `POST /api/v1/assistant/cart/reconcile`、`POST /api/v1/assistant/cart/quote` | 加购与报价 |
| `order:create` | `POST /api/v1/assistant/order` | 下单 |
| `payment_link:create` | `POST /api/v1/assistant/payment-links` | 生成支付链接 |

## 附：关键时序参数

| 项 | 值 |
| --- | --- |
| 授权码（authorization code） | 一次性，10 分钟 |
| enrollment code | 一次性，10 分钟，60s 内限 5 次 |
| access_token | 1 小时 |
| refresh_token | 30 天 family 绝对期限（刷新不顺延） |
| MCP pending auth（state 等待） | 10 分钟 |
| MCP token 存储 | 内存、按 sessionId 隔离，重启失效 |

## 附：主要端点

| 项目 | 端点 | 说明 |
| --- | --- | --- |
| ai-shop | `POST /api/oauth/enroll` | 申请一次性 enrollment code |
| ai-shop | `POST /api/oauth/enroll/client` | 实例登记，返回 client_id/secret |
| ai-shop | `GET /oauth/authorize` | 授权页（登录 + scope 确认） |
| ai-shop | `POST /api/oauth/authorize` | 签发授权码并 302 回调 |
| ai-shop | `POST /api/oauth/token` | 换码 / 刷新 token |
| ai-shop | `POST /api/oauth/revoke` | 撤销（用户 / 实例） |
| ai-shop-mcp | `GET /oauth/callback` | 接收授权码回调并换 token |
