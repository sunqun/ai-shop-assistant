# 登录注册剩余优化

日期：2026-11-29

状态：待实施。本文件记录登录注册在现有分层改造完成后的剩余优化，不包含安全、CSRF、限流或会话安全事项。

## 已完成

- Route 不再直接调用用户数据库 repository。
- 登录、注册、当前用户查询和授权确认已进入 `lib/application/auth/`。
- 用户数据库实现已移至 `lib/infrastructure/repositories/`。
- application 通过 `lib/ports/repositories/user-repository.ts` 依赖用户仓储。
- `lib/composition.ts` 统一组装认证用例依赖。
- 现有 API 路径、请求字段和响应结构保持不变。

## 剩余优化

### 1. 认证请求输入 schema 统一

当前登录、注册和授权 Route 仍使用手写 `typeof` 判断。按后端规则，外部输入应在 HTTP 边界使用 Zod schema。

建议新增认证请求 schema，并由 Route 统一解析：

- 登录：`username`、`password`、`authorizationConsent`。
- 注册：`username`、`password`、`confirmPassword`、`authorizationConsent`。
- 授权确认：`consent`。

schema 只负责结构和格式；application 仍保留用例前置条件校验。

### 2. 认证错误响应统一

当前认证 Route 仍各自返回 `{ error }`、局部 `code` 和局部状态码。按后端规则，错误码映射和错误响应应集中处理。

建议：

- 登录失败、用户名冲突、未登录、用户不存在和服务不可用使用稳定错误码。
- Route 不再自行维护业务错误映射。
- 统一返回 `code`、`message` 和可用的 `requestId`。
- 保留现有 API 路径和请求字段；响应兼容策略需要在实施前确认。

### 3. 认证用例测试补齐

当前已覆盖 application 基本调用链，但仍需补充 Route 契约和关键拒绝分支：

- 登录成功并建立 session。
- 错误凭据不建立 session。
- 注册成功、重复用户名和 session 建立。
- session 不存在或用户已被删除时返回未登录状态。
- 授权只作用于当前 session 对应用户。
- Route 输入错误时不调用 application 或 repository。
- 认证错误响应字段符合统一契约。

测试默认 mock port 和 session，不连接真实数据库。

### 4. 前端认证错误状态补齐

请求层已经能够透传 `code`、`status` 和 `requestId`，但登录弹窗仍主要依赖通用 Toast。需要由认证特性交互决定表单级错误的呈现和恢复：

- 登录失败保留输入内容并显示可识别的表单错误。
- 注册用户名冲突保持注册模式并提示冲突原因。
- 网络失败、业务失败和取消操作呈现不同状态。
- 提交期间禁止重复提交，完成后恢复可操作状态。
- 登录/注册失败时不关闭弹窗、不恢复等待中的原业务请求。

## 验收标准

- **AC-001**：认证接口收到结构不符合 schema 的请求时，在 Route 层拒绝，且不调用认证 application 用例。
- **AC-002**：登录凭据错误、用户名冲突、未登录和服务异常分别返回稳定错误码及统一错误响应字段。
- **AC-003**：注册失败时不创建用户、不建立 session，且 Route 契约测试能够验证该结果。
- **AC-004**：授权请求只能使用当前服务端 session 对应用户，测试中不得通过请求体传入其他用户标识改变目标用户。
- **AC-005**：登录或注册失败时，弹窗保持打开，表单显示错误并允许再次提交。
- **AC-006**：登录或注册成功时，Provider 更新当前用户并关闭弹窗；只有成功结果才恢复等待中的业务请求。

## 影响面

- `app/api/v1/auth/login/route.ts`
- `app/api/v1/auth/register/route.ts`
- `app/api/v1/auth/session/route.ts`
- `app/api/v1/me/authorization/route.ts`
- `lib/http/schemas/` 或认证 Route 邻近 schema 文件
- `lib/errors.ts`、`lib/http/errors.ts`、`lib/http/request.ts`（如项目统一错误模块已启用）
- `components/auth/api.ts`
- `components/auth/auth-provider.tsx`
- `components/auth/login-dialog.tsx`
- `testLibrary/auth/` 认证接口与组件测试

## 暂不纳入

- 安全策略、CSRF、限流、锁定、密码策略升级和会话失效机制。
- 数据库表结构调整。
- 外部 Agent API 的路径迁移或请求字段改名。
