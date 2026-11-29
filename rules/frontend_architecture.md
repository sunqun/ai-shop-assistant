# 前端架构分层规则

本文定义前端功能的目标架构，基于 Next.js App Router、React 和 TypeScript，面向桌面网页商城。重点是利用 Next.js 的路由约定与服务端/客户端组件边界组织代码，而不是要求每个功能都套用固定数量的目录或文件。

本文只规定前端组织和调用边界。价格、优惠资格、库存、订单、任务状态迁移及其服务端依赖方向，仍以 `rules/backend_architecture.md` 和已确认的业务规则为准。前端负责展示和交互，不复制服务端业务规则。

## 1. 设计原则

- **服务端优先。** App Router 页面和组件默认是 Server Components。只有需要浏览器状态、事件处理、浏览器 API 或客户端交互的部分才使用 Client Components。
- **路由负责组合。** 路由入口解析参数、选择数据来源并组合页面；具体 UI、交互和数据访问按路由专属或业务特性组织。
- **边界清楚。** 服务端能力、客户端能力、传输契约和展示组件分开；模块只能依赖其允许的下层。
- **业务规则单一。** 页面和客户端 hooks 消费服务端返回的报价、资格、库存和任务状态，不自行计算或授予。
- **按复杂度拆分。** 小功能可以少量文件完成；只有出现清楚的职责或复用边界时再拆目录，不为套结构创建空目录。

## 2. 分层结构

```text
app/
  (shop)/...                # 页面路由
    page.tsx                # Server Component 页面入口，组合页面
    loading.tsx             # 路由段加载状态
    error.tsx               # 路由段客户端错误边界
    _components/            # 仅该路由段使用的组件（可选）
  api/**/route.ts           # 需要 HTTP 接口时的 Route Handler
  providers.tsx             # 确有全局客户端 Provider 时使用
  globals.css               # 全局 reset、token 和基础样式

features/
  catalog/
    components/             # 特性 UI（可含 Server / Client Components）
    hooks/                  # 客户端交互与数据状态（需要时）
    client/                 # 浏览器端 HTTP 请求封装（需要时）
    server/                 # 服务端查询（需要时）
    actions.ts              # 'use server' 的 Server Actions（需要时）
    types.ts                # 特性类型（需要时）
  cart/ assistant/ orders/ auth/

components/
  ui/                       # 无业务语义的共享基础组件
  layout/                   # 可组合的共享布局部件

lib/
  client/                   # 浏览器安全的通用请求、hooks、工具
  server/                   # Next.js 服务端辅助能力（ports 实现归 lib/infrastructure/）

contracts/                  # 跨客户端/服务端使用的 HTTP DTO 或 schema
styles/                     # 全局设计 token、主题（需要时）
```

`app/api` 是服务端传输适配器，`lib/server` 是 Next.js 服务端辅助能力（ports 实现归 `lib/infrastructure/`），只有 `lib/client` 保证浏览器安全。`features` 与 `components` 中的模块不整体属于服务端或客户端，按各自边界分别标明（Server Component、Client Component、`'use server'` Action、服务端查询）。特性层按业务领域垂直切分，每个特性自包含 UI、交互状态、数据访问与类型；跨特性复用的内容下沉到共享层。

## 3. 依赖方向

服务端与客户端是两条独立链路，UI、HTTP 客户端和 Server Action 各走各的边界。代码依赖（import）与运行时调用分开看待：

```text
代码依赖（import，静态）：
  Server Component 页面 → 特性 UI / 共享 UI
  Server Component 页面 → 特性服务端查询 → 共用服务端用例
  Client Component    → 特性 HTTP 适配 → lib/client
  Client Component    → 特性 Server Action（定义处 import 共用服务端用例）
  Route Handler       → 共用服务端用例

运行时调用（HTTP，非模块依赖）：
  lib/client ──HTTP请求──> Route Handler
```

- 服务端代码（Server Component、服务端查询、Route Handler、Server Action）不依赖 `lib/client` 的请求客户端、hooks 或浏览器 API；客户端代码不依赖 `lib/server`、数据库或服务端密钥。
- `lib/client → Route Handler` 是运行时 HTTP 请求，不是模块 import；客户端模块不 import 服务端 route 文件。Server Action 在源码层面被客户端 import，运行时作为服务端函数执行。
- 页面在服务端组合特性 UI / 共享 UI 并调用服务端查询；客户端特性组件通过 `features/*/client` 调 HTTP，或直接调用特性导出的 Server Action，二者不经过同一层。
- `lib/client` 只依赖浏览器安全的基础设施，不依赖 `components/ui` 或任何 UI；共享 UI 与特性 UI 是页面组合的对象，不是请求客户端的下层。
- 共享 UI 不依赖特性类型和特性数据访问；基础设施不依赖具体业务。
- 特性之间默认由路由/上层页面组合。确需跨特性复用时，只依赖被依赖特性明确导出的公开 API，禁止引用其内部路径；依赖图保持无环。跨多个领域的流程放在明确的上层编排模块，不放进共享 UI 或通用基础设施。
- 服务端与客户端之间通过 HTTP 接口或 Server Action 通信，不共享服务端运行时模块。

## 4. 路由层 `app/`

- `page.tsx`、`layout.tsx` 等特殊文件负责路由级组合、参数读取、元数据和布局，不堆放长篇业务流程或跨路由复用逻辑。
- Server Component 可直接调用服务端读取用例获取数据，并把可序列化的初始数据传给 Client Components。Server Component、layout、metadata 和普通 GET 查询不得因渲染、刷新或预取触发业务变更；业务写入由明确的变更入口或后台任务执行，展示“处理中”不得顺带推进任务。Server Component 不应通过 HTTP 调用本项目自己的 Route Handler 来绕回服务端。
- 仅供单一路由或路由段使用的组件、常量、类型和辅助函数可以就近共置，例如放在 `_components/` 或路由专属文件中；跨路由或跨特性复用时再移至 `features/` 或共享层。
- `app/` 除 `page`、`layout`、`loading`、`error`、`route` 外，也可以包含 Next.js 支持的其他特殊文件（如 `not-found.tsx`、`template.tsx`、`default.tsx`、metadata 文件）及路由局部模块。不要用固定白名单阻止框架约定或路由局部共置。
- `error.tsx` 等错误边界按 Next.js 约定作为客户端边界；服务端错误记录和用户可见错误状态分别处理。

### Route Handler 与 Server Actions

- `app/api/**/route.ts` 适用于需要 HTTP 契约的入口，例如浏览器/Agent 共用接口、外部调用、Webhook 或明确的流式 HTTP 场景。它是传输适配器：验证输入、构造身份上下文、调用服务端用例、映射状态码和响应。
- Server Action 是仅供本应用界面调用的服务端函数，不是 HTTP 契约本身：Client Component 直接调用特性导出的 Action，传入可序列化参数；Action 在服务端校验输入后调用与 HTTP 相同的服务端用例，返回用例结果。
- Server Action 将用例结果映射为仅含必要字段、符合 React Flight 序列化约束的前端结果；不得直接返回数据库实体或服务端领域对象。
- 仅供本应用界面发起的变更，在适合的表单或交互场景可以使用 Server Actions。Action 必须验证输入、身份和权限，并调用共用服务端用例；不得把业务规则复制到 Action 中。
- Server Actions 不是授权机制本身。每次调用仍须校验身份、权限、输入和业务前置条件。
- 不为每个页面操作机械地同时创建 Server Action 和 Route Handler。根据调用方、HTTP 契约和复用需求选择入口；同一业务操作的权威规则仍落在共用服务端用例中。

## 5. 服务端与客户端边界

- Server Components、服务端查询、Server Actions 和 Route Handlers 可以使用服务端模块；数据库访问、密钥和服务端配置必须留在服务端。
- Client Components 通过文件顶部的 `'use client'` 标记建立客户端边界。客户端模块不得导入 `server-only` 模块、数据库访问、服务端密钥或仅供服务端运行的服务。
- 尽量把 `'use client'` 放在需要交互的叶子组件，避免整页进入客户端 bundle。Server Component 可以组合 Client Component。传入的值必须符合 React Flight 的序列化约束；Server Action 引用可按 Next.js 支持的方式传递，普通函数和服务端对象不得跨客户端边界传递。
- 服务端页面直接调用服务端查询/用例；浏览器端通过特性 HTTP 适配调用 HTTP 接口，或直接调用特性 Server Action。不要在 UI 组件内直接拼 URL 或分散处理底层 `fetch`。
- 服务端和客户端共享的仅限无副作用的传输契约或纯代码，不共享服务端运行时模块。

### 客户端请求约定

- 浏览器端对商城后端的请求统一通过共享请求客户端 `request()` 发起，成功返回 data，失败返回 errorMsg 及已有的 code/status/requestId；鉴权重试、错误归一化和默认错误 Toast 由该客户端统一处理。只有明确指定需要业务接管的接口，才在特性 `api.ts` 配置 `errorHandling: "caller"`，关闭该请求全部最终失败的底层 Toast（包括网络失败），由调用方处理；未配置或配置为 global 时统一提示，业务层不得重复 Toast 同一次接口失败。特性 `api.ts` 只做参数/响应适配并调用 `request()`，不在组件内直接 `fetch`、拼 URL 或复制底层错误处理。
- 服务端 LLM 调用（`lib/llm/OpenAIClient` 等）走独立的 OpenAI 兼容客户端，不套用商城 `request()`。
- 调用请求优先使用 `await`；`useEffect` 等不能声明为 `async` 的钩子内，把请求逻辑抽成 `async` 方法后调用，并处理竞态（依赖变化或卸载后丢弃过期结果）与异常，不强制统一 `.then` 或 async IIFE 语法。

### 缓存与重新验证

- 每个服务端查询要有明确缓存策略：公共/静态数据可缓存；用户相关数据不得进入跨用户共享缓存（按用户/会话隔离缓存键或关闭缓存）。
- 购物车、订单、报价、授权、任务等个性化数据默认不缓存或按用户隔离，避免串号。
- 变更（下单、对账、报价核销、任务推进等）后按数据依赖选择重新验证方式，只失效受影响数据，不做全量路由缓存兜底。具体 API（缓存控制、重新验证函数）按项目使用的 Next.js 版本选用，本文不固定其名称。
- 客户端查询库的缓存失效与 Next.js 服务端缓存分属两层，不得互相替代或形成重复状态源。

## 6. 特性层 `features/`

- 按业务能力组织特性，例如 `catalog`、`cart`、`assistant`、`orders`、`auth`。特性可以包含 UI、客户端交互、服务端查询、Server Action 适配和特性类型，但必须将 `client` 与 `server` 代码分开标识。
- 特性组件承载特性 UI；可复用的纯展示组件以 props、children、slots 和回调通信。它们不直接访问数据库，也不在展示组件中散落网络请求。
- 特性 hooks 组织客户端交互和状态，不把竞态、分页、去重、轮询等完整状态机堆进页面组件。优先复用选定的数据访问机制；不要在多个组件各自维护同一份服务端状态。
- 特性 HTTP 适配只处理该特性的 HTTP 参数/响应适配，并调用共享 `lib/client` 客户端。鉴权重试、错误归一化和默认错误 Toast 由共享基础设施提供；显式业务接管时由特性交互处理，包装函数须透传完整失败结果，不裁剪错误字段。同一接口只在一个特性里实现，其他特性复用而非复制。
- 特性服务端查询和 Server Actions 负责适配该特性的服务端用例，不在其中复制后端领域规则或绕过授权校验。服务端查询模块同样用 `server-only` 保护，防止被客户端误导入；`'use server'` 文件只导出 Server Actions，普通查询和辅助函数放在独立服务端模块。

## 7. 共享 UI、布局与基础设施

- `components/ui/` 放 Button、Card、Dialog、Toast、EmptyState 等无具体业务语义的组件。它们通过 props 接收内容和回调，不直接 fetch、不依赖特性类型。
- `components/layout/` 放可组合的通用布局部件。若 Header 等布局需要显示账号或购物车信息，由页面/Provider 传入数据或 slots，不直接导入具体特性。
- `lib/client/` 放浏览器安全的通用 API 客户端、请求错误类型、通用 hooks 和纯工具。请求客户端负责鉴权重试、错误归一化和默认错误 Toast，显式业务接管时不提示；不得操作页面 DOM 或导入服务端模块。成功提示和本地表单校验提示由业务交互负责。
- 鉴权重试只应用于安全可重放的请求（查询/读取）。可能重复产生副作用的变更操作（下单、对账、核销、任务推进等）要么携带服务端幂等键并在重试时复用同一键，要么关闭自动重试。
- `lib/server/` 仅放不属于 `lib/infrastructure`（ports 实现）和 `features/*/server`（特性查询入口适配）的 Next.js 服务端辅助能力，并用 `server-only` 等方式保护服务端边界；没有具体需要时不创建。业务用例和领域规则仍按后端架构规则落位，依赖组装集中在 `lib/composition.ts`。
- 共享基础设施不依赖 `app/` 或任何具体特性；只有真正跨特性、且语义稳定的能力才下沉共享层。

## 8. 数据与类型契约

- 跨 HTTP 边界的数据形状由服务端契约确定。前端 DTO 不直接 import 后端领域模型；跨前后端需要共用的 HTTP 请求/响应 DTO 或运行时 schema 放在中立的契约模块（`contracts/`），并确保该模块没有服务端副作用。
- 区分 HTTP 请求/响应 DTO 与服务端用例输入：Route Handler 将 DTO 转换成服务端用例输入；Server Action 校验入参后直接调用同一服务端用例。两条入口复用相同的业务校验规则，但不把 HTTP DTO 当作 Action 的参数契约，也不把用例输入直接暴露为 HTTP 契约。
- 仅供单一特性内部使用的 UI 类型放在特性内。API DTO、后端领域模型和 UI view model 不应仅为“类型统一”而混成一个模型；必要时在边界显式转换。
- 同一接口的 DTO 不因页面不同而重复定义。不同视图可以拥有不同的展示模型，但需由明确的转换逻辑生成。
- 金额、优惠、资格、库存和任务状态以服务端结果为准。前端只做格式化与展示，不重新报价、不授予资格、不推断交易成功。
- 所有外部输入在服务端边界验证；客户端校验只改善交互，不替代服务端校验。
- 错误结果应保留稳定 `code` 和必要的 `requestId`，供特性交互判断与展示，不只返回 `errorMsg`。

## 9. 状态管理

- **URL 状态**：可分享或应支持浏览器前进/后退的筛选、排序、分页和搜索条件，优先由 pathname/search params 表达。
- **服务端数据**：Server Component 初始读取优先采用服务端查询；需要客户端刷新、缓存、去重或失效时，使用项目选定的数据查询方案或特性 hooks。
- **局部 UI 状态**：弹窗开合、输入草稿、展开状态等放在最接近使用者的组件。
- **跨组件状态**：仅对确有跨树共享需求的状态使用 Context/Provider 或查询缓存，并明确数据所有者、更新方式和失效规则。Provider 按需要的最小范围挂载。
- 不要求每个项目必须采用 TanStack Query 或 SWR；引入查询库应解决具体缓存/失效需求，避免与现有机制并存形成重复状态源。
- 派生值优先直接计算；只有有证据的性能需要才使用 `useMemo`。避免用副作用同步一份可从 props/state 计算出的重复状态。
- 不用 `window.dispatchEvent(CustomEvent)` 字符串事件作为跨组件业务通信或缓存失效机制。

## 10. 样式

- 全局样式（通常为 `app/globals.css`）只放 reset、主题变量、设计 token 和必要的基础样式。
- 组件和特性样式优先使用就近的 CSS Modules 或仓库选定的等价隔离方案；特性专属样式不由全局文件交叉引用。
- 共享 token/主题可集中于 `styles/`；不要为样式集中而把所有组件样式写成全局选择器。

## 11. 新增代码落位

| 内容 | 建议位置 |
| --- | --- |
| 路由入口、页面组合、元数据 | `app/<route>/page.tsx` 等 Next.js 特殊文件 |
| 单一路由专属组件/辅助代码 | 对应路由段的 `_components/` 或局部文件 |
| 跨路由复用的业务 UI 与交互 | `features/<feature>/` |
| 无业务语义的基础组件 | `components/ui/` |
| 共享布局部件 | `components/layout/` |
| 浏览器通用请求与 hooks | `lib/client/` |
| Next.js 服务端辅助能力（ports 实现归 `lib/infrastructure/`） | `lib/server/` |
| 浏览器调用的特性 HTTP 适配 | `features/<feature>/client/` |
| 特性服务端查询 | `features/<feature>/server/` |
| 特性 Server Actions | `features/<feature>/actions.ts` |
| HTTP 对外入口 | `app/api/**/route.ts` |
| 跨前后端传输契约 | `contracts/` 或中立契约模块 |
| 全局样式和设计 token | `app/globals.css`、`styles/` |

路径是职责建议，不是必须创建的空目录清单。路由局部代码可留在 `app/`；达到复用或独立职责边界后再抽取。

## 12. 禁止事项

- 把跨路由复用的组件、hooks、数据访问函数或类型长期藏在路由段目录内部（路由局部共置的 `_components/`、hooks、类型和辅助函数除外）。
- 页面组件内直接 `fetch`、拼接 URL、手写请求错误处理或鉴权重试；Server Component 绕回本项目自己的 HTTP 接口。
- 同一接口在多个特性复制实现；前端类型直接 import 后端领域模型。
- 组件内手写分页游标、请求代际、去重、轮询等状态机，绕开数据获取层。
- 用 `window.dispatchEvent(CustomEvent)` 传递字符串事件做跨组件业务通信。
- 把 UI 动画、DOM 操作混进数据访问客户端；把特性组件塞进共享 UI 层。
- 让 `lib/client` 依赖 `components/ui` 或把 UI 当作请求客户端的下层。
- 让 Server Action 经过特性 HTTP 客户端层调用。
- 特性服务端查询模块不标记 `server-only`；`'use server'` 文件导出非 Action 的服务端函数。
- 前端与服务端共享运行时模块，导致 `server-only` / 浏览器 API 跨边界误用。
- Route Handler 或 Server Action 复制领域规则、绕过授权校验或作为授权机制本身。
- 对可能重复副作用的变更请求做无幂等保护的自动重试。
- 用户相关数据进入跨用户共享缓存；变更后不做按数据依赖的重新验证。
- 共享 UI 与通用基础设施反向依赖具体特性；特性跨依赖引用内部路径或形成循环。
- 全局样式承载页面/特性专属规则；前端重算报价、资格、库存或交易结果。

## 13. 结构检查

- `page.tsx` 等入口主要负责路由级组合；服务端读取不绕回本项目 HTTP，客户端数据访问不散落在组件中。
- `'use client'` 边界尽量局部；客户端依赖图不包含 `server-only`、数据库访问或服务端密钥。
- Route Handler 和 Server Action 做输入/身份/权限边界校验，并调用共用服务端用例，不复制领域规则。
- 服务端查询有明确缓存策略；个性化数据未进入共享缓存；变更后有按依赖的重新验证。
- 鉴权重试仅用于安全请求；变更请求有幂等保护或关闭自动重试。
- `lib/client` 不依赖 `components/ui`；Server Action 不经 HTTP 客户端层。
- 特性服务端模块有 `server-only` 保护；`'use server'` 文件只导出 Server Action。
- 共享 UI 与通用基础设施不依赖具体特性；特性跨依赖只通过公开入口且无循环。
- 同一接口或服务端状态没有多个互相独立的实现、缓存或重试机制。
- 前端不 import 后端领域模型，不重算服务端报价、资格、库存或交易结果。
- 全局样式不承载页面/特性专属规则；跨组件业务通信不依赖字符串自定义事件。
- 检查应依据依赖边界和职责，不以“某个文件必须在唯一目录”作为唯一判定标准。
