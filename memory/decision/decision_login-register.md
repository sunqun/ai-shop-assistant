# 决策记录：登录与注册设计

## 标题

登录与注册设计（账号存储、密码哈希、会话建立与输入校验）

## 日期

2026-11-28

## 版本号

v1

## 背景

商城面向网页端与 AI agent（MCP）两类调用方，需要账号体系支持登录/注册，为后续购物、下单与授权提供身份基础。登录/注册成功需建立会话，供后续请求识别用户。

## 决定

**账号存储**
- 用户存 MySQL `users` 表，字段 `userid`(UUID)、`username`、`password_hash`、`is_authorized`；`username` 唯一。
- 用户名最大 191 字符，密码长度 8~128。

**密码**
- 使用 scrypt 哈希存储，格式 `scrypt$盐$密钥`，盐 16 字节、密钥 64 字节。
- 校验用 `timingSafeEqual` 常量时间比较，避免时序侧信道。

**注册**
- `POST /api/v1/auth/register`：校验用户名非空、密码 8~128、`confirmPassword` 一致后创建用户。
- 注册默认 `is_authorized = false`，不自动授权 AI 自助下单。
- 成功即建立会话并返回用户信息。

**登录**
- `POST /api/v1/auth/login`：按用户名查用户，`verifyPassword` 校验密码。
- 凭据错误返回 `INVALID_CREDENTIALS`(400)，不区分用户名不存在与密码错误。
- 可携带 `authorizationConsent: true` 一次性授权；成功即建立会话。

**会话**
- 会话为无状态签名 cookie `ai_shop_session`，HMAC-SHA256 签名，payload 为 `{ userid, exp }`，有效期 7 天。
- `httpOnly`、`sameSite=lax`、生产环境 `secure`；用户身份一律取自服务端会话。

**退出**
- `POST /api/v1/auth/logout` 清除会话 cookie。

**MCP 侧登录**
- `shop_login` 调用商城 `/auth/login` 或 `/auth/register`，从 `set-cookie` 提取 `ai_shop_session`，存入内存 `ServerConfigManager`，按 MCP sessionId 隔离。

---

## 标题

登录与注册实现（服务端会话、建单同意与 OAuth 登录衔接）

## 日期

2026-11-30

## 版本号

v2

## 背景

按当前商城仓库实现更新记录。上方 v1 作为历史版本原样保留；当前浏览器身份采用数据库会话，外部 MCP 的用户访问授权另见 `decision_oauth.md`，不再以 v1 的 MCP Cookie 登录描述作为当前接入契约。

## 决定

**账号与密码**

- 用户保存在 MySQL `users`，UUID 标识用户，用户名唯一。服务端去除用户名首尾空白，注册用户名长度为 1～191，密码长度为 8～128，确认密码必须一致；登录校验用户名和密码非空。
- 密码使用 scrypt，格式为 `scrypt$盐$密钥`；随机盐为 16 字节、派生密钥为 64 字节，以十六进制保存。验证使用 `timingSafeEqual`，不向客户端返回密码哈希。

**注册与登录**

- `POST /api/v1/auth/register` 接收 `username`、`password`、`confirmPassword`、`authorizationConsent`；创建用户、建立会话，成功返回 201 和 `{ user: { userid, username, isAuthorized } }`。用户名冲突返回 409、`USERNAME_ALREADY_EXISTS`。
- `POST /api/v1/auth/login` 接收 `username`、`password`、`authorizationConsent`；凭据不正确统一返回 400、`INVALID_CREDENTIALS`，成功建立新会话并返回用户信息。
- `authorizationConsent` 只有严格等于布尔值 `true` 才算同意，缺省为 false。注册按该值写入 `is_authorized`；登录时 true 可将未授权用户改为已授权，false 不会撤销已有授权。
- 当前网页登录和注册弹窗的同意框默认勾选，可由用户取消。服务端仍按请求中的明确布尔值处理，不能把界面默认值描述成接口默认授权。
- 已登录用户也可通过 `POST /api/v1/me/authorization`，提交 `{ consent: true }` 授予 AI 助手代建订单同意。当前入口只授予、不提供撤销该业务同意的能力。

**服务端会话与退出**

- `ai_shop_session` Cookie 只保存 32 字节安全随机数生成的 base64url `sessionId`。数据库 `user_sessions` 保存其 SHA-256 哈希、用户、过期时间和撤销状态，不保存原始会话令牌。
- Cookie 与数据库会话有效期均为 7 天；Cookie 设置 `httpOnly`、`sameSite=lax`、`path=/`，生产启用 `secure`。
- 每次读取按哈希查找存在、未撤销且未过期的记录；无 Cookie、无有效记录或查询异常均视为未登录。旧 HMAC Cookie 没有兼容读取逻辑。
- `GET /api/v1/auth/session` 返回当前数据库用户，未登录或用户不存在返回 `{ user: null }`。
- `POST /api/v1/auth/logout` 先撤销当前 Cookie 对应的数据库会话，再清除 Cookie；不撤销其他会话或 OAuth 授权。数据库撤销失败时不宣称已完成退出。

**前端恢复与 OAuth 衔接**

- 登录、注册请求关闭 401 自动重试；AuthProvider 维护用户、加载和弹窗状态，登录成功后恢复待处理的安全读取请求。
- OAuth 未登录时跳转首页并携带 `login=1` 和 `returnTo`。登录或注册成功后返回该地址；只允许经 URL 解析确认同源的相对路径，拒绝 `//`、反斜杠及外站地址。
- 商城会话用于网页身份；外部 MCP 资源请求采用 OAuth Bearer access_token。OAuth scope 授权与 `is_authorized` 是独立事实，OAuth 客户端不能通过授权流程设置后者。

**实现与验证边界**

- HTTP 入口位于 `app/api/v1/auth/`；应用用例在 `lib/application/auth/`；账号、会话持久化分别在 `user-repository.ts`、`session-repository.ts`；Cookie 适配在 `lib/auth/auth-server.ts`。
- 当前注册用户写入与建立会话不是同一事务，建立会话失败不代表用户创建被回滚；登录写入业务同意与建立会话也不是同一事务。
- 本记录依据源码整理，不代表登录注册实际入口、数据库或端到端验收已经通过；本次整理未运行测试或连接数据库。

## 否掉的方案

- 不再采用 v1 的无状态 HMAC Cookie：改为随机会话标识与服务端记录，支持服务端过期及退出撤销。
- 不再采用“注册一律不授权”的描述：当前接口允许用户明确同意后注册即保存业务授权。
- 不再把 MCP 保存商城 Cookie 作为当前访问授权方案；外部实例登记、用户授权与令牌使用单独的 OAuth 契约。

## 变更点

- 会话从签名 payload 改为数据库持久化的随机 sessionId，退出新增服务端撤销。
- 明确登录、注册和独立授权入口对 `authorizationConsent`、`isAuthorized` 的实际处理及界面默认状态。
- 补充会话查询、登录恢复、同源返回地址与 OAuth 的边界，并记录当前非事务步骤及未验证范围。
