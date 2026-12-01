# AI 商城整体架构

本文说明 AI 商城（`ai-shop`）的整体架构：技术栈、前后端分层、领域划分、入口适配器、数据一致性与安全边界。详细约束见 `rules/`（`backend_architecture.md`、`frontend_architecture.md`、`security.md`、`database.md`），本文只做汇总与导航。

## 1. 技术栈与总体形态

- Next.js 15（App Router）、React 19、TypeScript。
- HTTP 后端由同一应用的 Route Handlers 承载（Node.js 运行时），不拆分独立后端进程。
- MySQL / `mysql2` 存储；Zod 做输入校验。
- 测试：Vitest + Testing Library；CI 使用 Node.js 22。
- 面向桌面网页商城，不接入真实支付、物流、退款、售后。

单一应用同时承载「网页商城」与「Agent 结构化接口」两类入口，二者共享同一套应用用例与领域规则。

## 2. 总体分层

```
入口适配器 → application → domain
                          → ports ← infrastructure
```

- **domain**：纯业务规则，无 I/O、无框架依赖。
- **application**：用例编排、授权上下文、事务边界。
- **ports**：application 所需的外部能力接口（repository / transaction / llm）。
- **infrastructure**：ports 实现（数据库驱动、事务、repositories、LLM 供应商）。
- **入口适配器**：HTTP Route、Agent、MCP、后台任务，均只调用组装好的 application 用例。

依赖组装集中在 `lib/composition.ts`（server-only），由它把 infrastructure 的 ports 实现注入 application；业务入口不得 import infrastructure 或自行拼装。

## 3. 后端分层（`lib/`）

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 领域规则 | `lib/domain/` | 价格、优惠资格、库存分配、购物车/报价、订单、评论、任务状态机、闪购、支付短链等纯逻辑 |
| 应用用例 | `lib/application/` | 用例前置条件校验、可信身份上下文、ports 取数、调用 domain、持久化、事务边界 |
| 端口 | `lib/ports/` | repository / transaction / llm 等最小能力契约 |
| 基础设施 | `lib/infrastructure/` | 连接池、事务实现、repositories（SQL + 行映射）、LLM 供应商 |
| 稳定错误契约 | `lib/errors.ts` | `AppError`（code + 结构化详情），不依赖 HTTP |
| HTTP 适配 | `lib/http/` | 输入 schema、稳定错误码到 HTTP status 的唯一映射、响应助手 |
| 服务端身份 | `lib/auth/` | 会话、密码、OAuth server/client、OAuth 加密、OAuth 管理 |
| 意图解析 | `lib/intent/` | 意图路由、结构化抽取、上下文补槽、条件合并/撤销、数值校验 |
| 对话/搜索编排 | `lib/agent/` | 搜索/对话编排、工具注册、搜索会话、受控购物 ReAct |
| 入口侧模型协议 | `lib/llm/` | 模型客户端、结构化工具调用、错误/重试、通用 ReAct |
| MCP 入口 | `lib/mcp/` | 目录/交易/支付短链工具契约与转发（当前为进程内工具） |

### 关键领域模块

- 价格与优惠：统一入口 `quoteCartInTransaction()` → `lib/domain/pricing/calculate-best-quote.ts` 的 `calculateBestQuote()`；金额用整数最小货币单位，转换/舍入集中在 pricing。
- 优惠资格：集中在 `lib/domain/promotion/promotion-eligibility.ts`，下单事务内再次验证并核销。
- 库存：`lib/domain/inventory/`（`allocation.ts`、`reservations.ts`），服务端可分配量为准，24 小时预留与到期重校验。
- 任务状态机：`lib/domain/shopping-tasks/`（`state-machine.ts`、`action-transition.ts`）。
- 购物车与报价：`lib/domain/commerce/`（`cart-rules.ts`、`quote-rules.ts`、`models.ts`）。
- 评论：`lib/domain/reviews/`（`rules.ts`、`progress.ts`、`types.ts`），公开脱敏来源，保留快照分页与真实进度。
- OAuth scope：`lib/domain/oauth/scopes.ts`，五项白名单 `catalog:read` / `reviews:read` / `cart:write` / `order:create` / `payment_link:create`。

## 4. 入口适配器

入口可以不同，但必须调用同一套 application 用例；入口不得直接访问 repository、数据库或领域规则。

| 入口 | 位置 | 说明 |
| --- | --- | --- |
| HTTP Route | `app/api/**/route.ts` | 薄适配器：读请求/会话、Zod 解析、构造 actor/context、调 application、包装响应、映射错误 |
| 后台/定时任务 | `app/api/internal/**/route.ts` | cron 触发（闪购、库存到期），只做内部密钥校验并复用 application |
| Agent | `lib/agent/` | 搜索/购物对话编排，模型输出为不可信输入，须结构化解析 + schema + 权限 + 服务端数据校验 |
| MCP | `lib/mcp/` | 进程内工具，只调用 application 用例，不直接调用 ports |

## 5. 前端分层

见 `rules/frontend_architecture.md`，要点：

- **服务端优先**：App Router 页面默认 Server Components，只有需要交互/浏览器 API 的部分标 `'use client'`。
- **`app/`**：路由组合、`page.tsx`/`layout.tsx`/`loading.tsx`/`error.tsx`，以及 `app/api/**` 的 Route Handler。
- **`features/`**：按业务垂直切分（`catalog`、`cart`、`assistant`、`orders`、`auth`、`payment-links`），自包含 UI / hooks / client / server / actions / types。
- **`components/`**：`ui/`（无业务语义基础组件）、`layout/`（共享布局部件）。
- **`lib/client/`**：浏览器安全通用请求客户端、鉴权重试、错误归一化、默认 Toast。
- **`contracts/`**：跨前后端共用的 HTTP DTO / schema，无服务端副作用。

两条链路：

- 服务端：Server Component 页面 → 特性服务端查询 → 共用服务端用例。
- 客户端：Client Component → 特性 HTTP 适配（`features/*/client`）→ `lib/client` → Route Handler；或直接调用特性 Server Action。

前端只展示服务端返回的报价、资格、库存与任务状态，不自行计算或授予；金额/优惠/库存/任务状态以服务端结果为准。

## 6. 数据与一致性

- 连接池唯一入口 `lib/infrastructure/db/pool.ts` 的 `getDbPool()`；配置由环境变量解析（`MYSQL_URL`/`DATABASE_URL` 或 `MYSQL_HOST` 等字段）。
- SQL 用参数绑定；动态字段/排序走白名单。Repository 负责参数绑定、SQL、行锁定与行映射，不做业务判断。
- 事务边界由 application 决定，repository 不自行开启/提交/回滚；需要原子提交的锁定读取、订单写入、报价核销、库存消费及必要任务迁移在同一事务内完成。
- 慢调用（模型、网络）不在数据库事务或行锁范围内执行。
- 锁顺序、operation token、revision、幂等键绑定；提交结果不确定时用原任务 recover，不盲目重放非幂等操作。
- schema 与种子集中在 `db/`（`ddl.sql` / `dml.sql`），版本化迁移放 `db/migrations/`；不重写已交付迁移，不运行时补表或降级约束。

## 7. 安全与授权

见 `rules/security.md`，要点：

- 密钥只从服务端 `process.env` 读取，不进 `NEXT_PUBLIC_*` 或客户端 bundle；缺失即 fail-closed。
- 会话用随机 `sessionId`（httpOnly Cookie），服务端只存哈希；密码用 scrypt + 随机盐，常数时间比较。
- actor/context 契约由 application 定义，`lib/auth` 与入口适配器从可信来源（会话、OAuth access_token）构造；不信任客户端/模型自报的身份、来源、资格、金额、数量、库存。
- 外部 MCP 客户端走 OAuth：实例登记（`client_id`/`client_secret` 哈希存储）、PKCE、confidential client、一次性授权码、refresh family 轮换；Bearer access_token 须通过 scope 与资源所有权双重校验。
- 意图解析不授予交易权限；自然语言确认/取消只在命中精确命令且匹配当前任务与报价时才可授权。
- 授权失败只返回稳定错误码，不泄露内部毛利、推荐分、数据库细节。

## 8. 数据库

- 表结构 `db/ddl.sql`、种子 `db/dml.sql`、版本化迁移 `db/migrations/`。
- 订单、会话、用户、购物车、报价、库存预留、评论快照、闪购预约、OAuth 实例/授权/token 等按需落表。
- 文档和单测不连真实数据库；`SHOPPING_TASK_DB_TEST=1` 仅用于明确授权的隔离测试库。

## 9. 测试

- `testLibrary/` 按领域组织：`auth`、`domain`、`intent`、`ommerce`。
- 默认 mock 隔离数据库和模型；真实 MySQL 集成用例未开启时跳过，不计为通过。
- 仅类型检查与代码质量检查默认执行：`npm run typecheck -- --incremental false`、`npm run lint`；全量测试仅在明确要求时运行。

## 10. 关键目录索引

| 位置 | 职责 |
| --- | --- |
| `app/` | 页面路由、`app/api/**` HTTP 边界 |
| `features/` | 业务特性 UI / hooks / client / server / actions |
| `contracts/` | 跨前后端 HTTP DTO / schema |
| `lib/domain/` | 纯业务规则 |
| `lib/application/` | 用例编排、授权上下文、事务边界 |
| `lib/ports/` | 外部能力接口 |
| `lib/infrastructure/` | ports 实现（连接池、事务、repositories、LLM） |
| `lib/composition.ts` | server-only 组装入口 |
| `lib/http/` | HTTP schema、错误码映射、响应助手 |
| `lib/auth/` | 会话、密码、OAuth |
| `lib/intent/` | 意图路由与结构化抽取 |
| `lib/agent/` | 搜索/购物对话编排 |
| `lib/llm/` | 入口侧模型协议与 ReAct |
| `lib/mcp/` | 进程内 MCP 工具 |
| `db/` | schema、种子、迁移 |
| `testLibrary/` | 自动化测试 |
