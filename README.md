# AI 商城（交付内容）
- 网址：https://ai-shop-assistant-production-c8ca90ba.up.railway.app 
- 代码地址：
    商城：https://github.com/sunqun/ai-shop-assistant.git
    MCP：https://github.com/sunqun/ai-shop-mcp.git
- 基于 Next.js App Router 的桌面网页商城，内置 AI 搜索助手与 AI 购物对话页。用户可浏览/搜索商品、查看详情与评论、维护购物车并结账创建订单记录；本期不接入真实支付、物流、发货、退款或售后。

## 功能概览

- 商品：分类/关键词筛选、推荐/评分/价格排序、服务端分页、详情与公开脱敏评论。
- 普通购物车：加购、改量、移除、库存分配、勾选结算与报价。
- AI 助手：首页搜索助手（自然语言查商品/规格/库存）与 `/assistant` 购物对话页（手动确认 / 自动下单两种模式）。
- 库存与报价：24 小时库存预留、统一优惠计价（满减 A / 免运 B / AI 折扣 C）。
- 交接短链：登录用户生成单商品短链，可匿名查看并结账。
- 订单：创建订单记录并查询本人订单；建单需登录且显式授权。

## SKILL（交付内容）

### 全局SKILL
- 代码生成+CodeReview+测试用例生成+自检流程化调用：[`delivery-docs/skills/requirements-to-delivery.md`](delivery-docs/skills/requirements-to-delivery.md)
- 代码CodeReview：[`delivery-docs/skills/code-review.md`](delivery-docs/skills/code-review.md)
- 需求分析：[`delivery-docs/skills/requirements-analysis.md`](delivery-docs/skills/requirements-analysis.md)

### ai-shop-mcp 调用
- [`delivery-docs/skills/ai-shop-mcp-guide.md`](delivery-docs/skills/ai-shop-mcp-guide.md)

### 价格计算校验
- [`delivery-docs/skills/price-audit.md`](delivery-docs/skills/price-audit.md)

## AI Agent 结构化接口（交付内容）

商城提供一组可供外部 AI agent（Claude、ChatGPT、Gemini 等）调用的结构化 HTTP 接口，形式为「附带文档的 API」，复用 `/api/v1/` 下的注册/登录、授权、搜索、加购、报价、下单与支付短链路由。接口以会话 Cookie `ai_shop_session` 鉴权，用户身份取自服务端会话。

完整契约、请求/响应示例与端到端 curl 流程见 [`delivery-docs/ai-shop/agent-api.md`](delivery-docs/ai-shop/agent-api.md)。

## MCP 调用（交付内容）

除直接调用结构化 HTTP 接口外，另有独立项目 `ai-shop-mcp` 把这些接口封装为 `shop_*` MCP 工具（登录 / 搜索 / 加购 / 报价 / 下单 / 支付短链 / 评论），供 Cursor、Trae 等 Agent 通过 SSE 协议调用，复用同一套会话 Cookie 鉴权与接口契约。接入步骤与走通案例见 [`delivery-docs/ai-shop/ai-shop-mcp-guide.md`](delivery-docs/ai-shop/ai-shop-mcp-guide.md), 运行流程见 [`delivery-docs/ai-shop/agent-shopping-run.md`](delivery-docs/ai-shop/agent-shopping-run.md)。

## 其他文档导航

- 初始需求与设计：[`docs/v0.1.0/`](docs/v0.1.0/)（需求分析、前后端技术设计、模块拆分）
- 当前实现方案：[`docs/v0.1-current/`](docs/v0.1-current/)（需求功能清单、前端/后端技术文档）
- 需求调整与疑问：[`delivery-docs/DECISION.md`](delivery-docs/DECISION.md)
- AI协调记录：[`delivery-docs/AI_NOTES.md`](delivery-docs/AI_NOTES.md)
- 意图识别测试案例：[`delivery-docs/INTENT_TEST.md`](delivery-docs/INTENT_TEST.md)

#### 技术栈

- Next.js 15（App Router）、React 19、TypeScript
- HTTP 后端由同一应用的 Route Handlers 承载（Node.js 运行时）
- MySQL / mysql2、Zod 参数校验
- 测试：Vitest + Testing Library；CI 使用 Node.js 22

## 快速开始

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 本地开发服务 |
| `npm run typecheck` | TypeScript 静态检查 |
| `npm run lint` | ESLint 检查 |
| `npm test` | Vitest 单次执行 |
| `npm run build` | 生产构建 |

## 环境变量

订单记录写入 MySQL，需先按 `db/ddl.sql` + `db/dml.sql` 初始化数据库。生产环境至少需要 `AUTH_SESSION_SECRET`，以及以下任一组 MySQL 连接变量：

- `MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_DATABASE`、`MYSQL_USER`、`MYSQL_PASSWORD`
- Railway 默认变量 `MYSQLHOST`、`MYSQLPORT`、`MYSQLDATABASE`、`MYSQLUSER`、`MYSQLPASSWORD`
- `MYSQL_URL` 或 `DATABASE_URL`（格式为 `mysql://用户名:密码@主机:端口/数据库名`）

应用优先读取带下划线的变量，其次读取 Railway 变量和连接 URL。`users` 表未初始化时注册接口返回 503；部署后请确认已执行 `db/ddl.sql` 与 `db/dml.sql`。

## 项目结构

| 位置 | 职责 |
| --- | --- |
| `app/` | 页面、页面组件、客户端状态与 `api.ts` 请求封装 |
| `app/api/v1/` | HTTP 边界：登录态、参数校验、调用业务服务、错误码与响应 |
| `components/` | 跨页面组件与全局 Provider（登录/语言/提示/布局） |
| `features/` | 按业务特性组织的 UI、交互与客户端请求（assistant/cart/catalog/payment-links） |
| `contracts/` | 跨前后端共用的 HTTP DTO / schema |
| `lib/auth/` | 服务端会话、密码与 MCP 凭证校验 |
| `lib/client/` | 浏览器端通用请求封装、鉴权重试与 Toast |
| `lib/intent/` | 统一意图路由、结构化抽取、上下文补槽、条件合并/撤销与数值校验 |
| `lib/agent/` | 搜索/对话编排、工具注册、搜索会话、受控购物 ReAct |
| `lib/llm/` | 模型客户端、配置、结构化工具调用、错误/重试与通用 ReAct |
| `lib/mcp/` | 目录/交易/交接链接工具契约与转发（当前为进程内调用） |
| `lib/domain/` | 纯业务规则：价格/优惠/库存/购物车/报价/订单/评论/任务状态机 |
| `lib/application/` | 用例编排、授权上下文与事务边界 |
| `lib/ports/` | application 所需的外部能力接口（repository/transaction/llm/runtime） |
| `lib/infrastructure/` | ports 实现：连接池、事务、repositories、LLM 供应商 |
| `lib/composition/` | server-only 组装入口，把 infrastructure 注入 application |
| `lib/http/` | HTTP schema、错误码映射与响应助手 |
| `db/` | 数据库结构（`ddl.sql`）与种子数据（`dml.sql`） |
| `testLibrary/` | 自动化用例（`auth` / `domain` / `intent` / `ommerce`） |


