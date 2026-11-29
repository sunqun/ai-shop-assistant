# 后端分层规则

后端代码按职责分层。新增和修改代码先确定所属的业务用例、领域规则、外部适配器或传输入口，再放入对应目录。所有入口共享同一套 application 用例和 domain 规则，不在入口复制业务逻辑。

## 分层结构

```text
app/api/**/route.ts                 # HTTP 传输适配器（含 internal/** 定时任务触发入口）
lib/
  application/                      # 用例编排、授权上下文、事务边界
    cart/ order/ task/
  domain/                           # 纯业务规则与领域模型
    pricing/ inventory/ promotion/ task/
  ports/                            # application 所需的外部能力接口
    repositories/ transaction.ts llm.ts
  errors.ts                         # 稳定错误码与 AppError 契约（不依赖 HTTP）
  composition.ts                    # server-only 组装入口（组装 infrastructure 实现到 application）
  infrastructure/                   # ports 的具体实现（第三方 SDK、HTTP client、数据库驱动）
    db/pool.ts repositories/ transaction.ts
    llm/                            # LLM port 实现与供应商 SDK
  http/                             # HTTP schema、错误码映射与响应助手
    errors.ts request.ts schemas/
  auth/                             # 服务端身份验证与可信上下文构造（实现 application 的 actor/context 契约）
  agent/ intent/                    # 非 HTTP 入口编排与意图解析
  llm/                              # 入口侧协议解析与结构化输出（供 agent/mcp 使用）
  mcp/                              # MCP 入口协议与工具适配
```

`app/api`、Agent、MCP 和后台任务都是入口适配器。入口可以不同，但必须调用同一套 application 用例；入口不得直接访问 repository、数据库或领域规则。

## 新增代码落位

| 内容 | 落位 |
| --- | --- |
| 业务规则纯逻辑（价格、资格、库存、状态迁移） | `domain/<领域>/` |
| 用例编排（含事务边界、跨领域组合） | `application/<领域>/` |
| application 所需的外部能力接口（repository/transaction/llm） | `ports/` |
| 稳定错误码与 AppError 契约 | `lib/errors.ts` |
| 依赖组装（把 infrastructure 实现注入 application） | `lib/composition.ts` |
| 数据访问实现（SQL + 行映射） | `infrastructure/repositories/<aggregate>-repository.ts` |
| 第三方 SDK / HTTP client / 数据库驱动实现 | `infrastructure/` |
| LLM port 实现与供应商 SDK | `infrastructure/llm/` |
| 服务端身份验证与可信上下文构造（实现 application 的 actor/context 契约） | `lib/auth/` |
| 入口侧模型协议解析与结构化输出 | `lib/llm/` |
| MCP 入口协议与工具适配 | `lib/mcp/` |
| HTTP 输入 schema | 对应 route 旁或 `lib/http/schemas/` |
| 新增 / 调整 HTTP 接口 | `app/api/**/route.ts`（薄适配器） |
| 后台 / 定时任务触发入口（cron 调用） | `app/api/internal/**/route.ts`（复用 application） |

## 依赖方向

```text
入口适配器 → application → domain
                         → ports ← infrastructure
```

- `domain` 不依赖 application、ports、infrastructure、app、Next.js、数据库、网络、会话或运行时环境。
- `application` 依赖 domain、ports 和 `lib/errors.ts` 的共享错误契约，不依赖具体 repository、数据库驱动、Next.js 或 `lib/http`。
- `ports` 由 application 按用例需要定义，只描述能力和数据契约，不包含 SQL、框架对象或具体实现。
- `infrastructure` 实现 ports，可以依赖数据库驱动、网络客户端、Next.js runtime 和进程配置。
- 入口适配器只依赖 application、`lib/composition.ts`（server-only 组装模块）、`lib/llm`（仅用于解析和校验模型输出，不执行业务用例）、对应输入 schema、身份适配器和传输助手。
- 依赖组装集中在 `lib/composition.ts`：由它把 infrastructure 的 ports 实现注入 application 用例；业务入口只调用组装好的用例，不 import infrastructure 或自行拼装。该文件首行加 `import "server-only"`，防止数据库驱动和供应商 SDK 通过错误 import 进入客户端 bundle。
- 禁止 domain/application 反向 import 入口适配器或 infrastructure 的具体实现。

## 领域层 `lib/domain/**`

- 只放可独立验证的业务规则、值对象、领域结果和状态迁移函数。
- 输入为已加载的数据和明确上下文，输出纯结果或领域错误；不读数据库、不发网络、不读取 session 或环境变量。
- 价格、优惠资格、库存分配、任务状态迁移和报价有效性等规则只能在 domain 定义。
- 不得用隐式默认值补全身份、商品、金额、数量、库存或授权；信息不足时返回明确的校验或澄清结果。
- 金额使用整数最小货币单位；转换和舍入规则集中在 pricing domain。
- Domain 错误使用稳定领域错误码，不携带 HTTP 状态码和 HTTP 文案。

## 应用层 `lib/application/**`

- 每个公开用例一个入口函数，负责验证用例前置条件、读取可信身份上下文、通过 ports 取数、调用 domain、持久化结果并返回用例结果。
- application 决定哪些操作必须在同一事务中完成，不直接操作数据库驱动；infrastructure 负责事务的开启、提交、回滚和连接释放。
- 有事务的用例通过 transaction port 执行；事务范围覆盖需要原子提交的锁定读取、订单写入、报价核销、库存消费及必要的任务迁移。
- 普通只读查询使用受控查询能力；需要行锁、原子提交或一致性快照的读取在事务回调提供的 opaque transaction context 中调用。repository 不得自行开启、提交或回滚事务，连接生命周期由基础设施管理。
- 模型、网络和其他慢速外部调用不得在数据库事务或行锁范围内执行。
- application 不返回 `NextResponse`、数据库行对象或模型原始响应，只返回稳定的用例结果或错误。
- 权限、来源、优惠资格和任务绑定由服务端上下文与持久化事实决定，不能信任客户端或模型自报字段。
- 确认、取消、恢复和提交等操作校验当前用户、任务/报价版本、operation token、revision 和幂等绑定。

## 端口 `lib/ports/**`

- 端口由 application 为完成用例而定义，描述最小能力和业务数据契约。
- Repository port 描述业务所需的查询与写入，不暴露 SQL、连接池、ORM 类型或任意查询接口。
- Transaction port 描述事务执行能力，只暴露 opaque transaction context，不把数据库连接泄漏到 domain、application 或入口。
- 时钟、随机数、模型调用及其他外部能力，仅在影响用例可测试性或一致性时定义端口；application 需要模型能力时通过 LLM port 调用，不直接依赖 `lib/llm`。LLM port 由 `infrastructure/llm` 实现，供应商客户端也放在 `infrastructure/llm`。
- 第三方 SDK 类型和实现细节留在 infrastructure。

## 基础设施层 `lib/infrastructure/**`

- `lib/infrastructure/` 是 ports 的唯一实现落位。前端/Next.js 侧的特性查询入口适配放 `features/*/server/`，不属于 ports 实现的 Next.js 服务端辅助能力放 `lib/server/`，三者不混用。
- `db/pool.ts` 负责环境解析和连接池配置，并受控地暴露 `getDbPool()`。
- `transaction.ts` 实现 transaction port，负责 connection 获取、begin、commit、rollback 和释放。
- `repositories/` 实现 repository ports。函数负责参数绑定、SQL、锁定和行映射，不做优惠、权限、状态迁移或报价判断。
- repository 的连接由基础设施管理，不向上层暴露驱动类型。普通只读查询使用受控查询能力；事务内操作必须使用当前事务上下文，禁止另取连接执行。动态排序、字段名和 SQL 片段使用白名单。
- 第三方 SDK、HTTP client、数据库驱动等具体实现放在 `infrastructure/`，转换为 ports 定义的结果，不把第三方原始响应传给 domain。
- 数据库迁移放在 `db/migrations/`，同步 `db/ddl.sql`、类型和测试；迁移不属于请求处理逻辑。

## 入口适配器

### HTTP `app/api/**/route.ts`

Route 只负责读取 request/requestId 和服务端 session、使用 Zod 解析输入、构造可信 actor/context、调用 application、包装成功响应并映射错误。Route 禁止 SQL、repository 调用、事务控制、报价/库存/资格判断、订单状态迁移和自定义业务错误映射。

输入 schema 放在 route 旁或 `lib/http/schemas/`，负责结构和格式校验。application 仍须验证用例前置条件，因为 MCP、Agent 和后台入口不经过 HTTP route。

### Agent、LLM、MCP 和后台入口

- 后台/定时任务的触发入口为 `app/api/internal/**`（cron 调用），只做内部密钥校验并复用 application 用例，不直接写 SQL 或事务。
- `lib/mcp` 是入口协议与工具适配，只调用 application 用例，不得直接调用 ports；也不得被 domain、application 或 infrastructure 反向依赖。
- `lib/llm` 只负责入口侧协议解析与结构化输出，不实现 application port；`infrastructure/llm` 实现 `ports/llm.ts`。依赖组装由统一的 server composition 入口（`lib/composition.ts`）完成，业务入口不得绕过 application。
- 必须复用 application 用例，不因入口不同复制下单、报价、库存或任务状态逻辑。
- 模型输出是未受信任输入，须经过结构化解析、schema 校验、权限校验和服务端数据校验。
- 意图解析不授予交易权限；自然语言确认/取消只有命中精确命令并匹配当前任务与报价时才可授权。
- Agent/MCP 可以准备候选、购物车和报价；建单和库存消费只能由 application 按服务端状态机执行。

## 身份与授权

- actor/context 契约由 application 定义；`lib/auth` 与各入口适配器验证身份并构造该类型，application 不反向依赖 `lib/auth`。
- application 接收 actor/context，不把客户端声明的用户 ID、角色、来源或优惠资格当作可信依据。
- 资格判断属于 domain；application 通过 ports 读取所需事实后传入 domain。
- 授权失败使用稳定错误码，不泄露内部规则、毛利、推荐分或数据库细节。

## 错误与响应

- `lib/errors.ts` 定义稳定错误码和 AppError（code + 结构化详情），不依赖 HTTP、Next.js 或数据库。
- domain/application 只返回或抛出稳定错误码和 AppError，不依赖 `NextResponse` 或 `lib/http`。
- `lib/http/errors.ts` 只负责稳定错误码到 HTTP status/文案的唯一映射，并构造 HTTP 错误响应。
- `lib/http/request.ts` 统一处理 requestId、成功响应包装、AppError 响应和未预期异常兜底。
- Route 不维护自己的状态码映射。未预期异常不得把堆栈、SQL、密钥或内部对象返回客户端。
- 业务可预期失败转换为稳定结果；未预期异常记录后交给适当的错误边界。上述统一兜底仅适用于 HTTP 入口，不得用通用 catch 把框架导航控制流（如 Next.js 的 `redirect()`）转换成普通业务错误。

## 数据与一致性

- 按实际商品 ID 从服务端读取商品；客户端提交的名称、价格、库存和优惠金额不可信。
- 勾选变化必须重新调用统一报价用例，只结算当前报价绑定条目，并保留未勾选条目。
- 新订单保存名称、数量和单价快照；历史缺失不得用当前商品信息补造。
- 订单写入、报价核销、库存消费和必要的任务迁移在同一事务内保持一致。
- 保留用户范围、operation token、revision、阶段、幂等绑定和锁顺序；提交不确定时使用原任务 recover，不盲目重放非幂等操作。

## 禁止事项

- Route、Agent 或 MCP 直接访问数据库或实现业务规则。
- Domain 读取数据库、session、环境变量或网络资源。
- Repository 判断权限、优惠、库存可售性、报价最优解或任务状态是否合法。
- 为不同入口复制价格、资格、库存或订单流程。
- 用当前商品、模型推断或旧响应伪造缺失历史数据或成功结果。
- 将内部毛利、推荐分、加权规则、数据库错误或模型原始响应暴露给客户端。

## 结构检查

- `domain` 不出现 `next/*`、`mysql2`、数据库 repository、HTTP 类型、session 或网络客户端 import。
- `application` 不出现 `NextRequest`、`NextResponse`、SQL 字符串、数据库驱动、`lib/http`、`lib/auth`、`lib/llm`、`lib/mcp` 或 infrastructure 具体实现（repository/llm 等）import；可依赖 `lib/errors.ts` 共享错误契约。
- `ports` 不出现 SQL、数据库连接、Next.js 或第三方 SDK 类型。
- `beginTransaction`、`commit`、`rollback` 和连接释放只在 infrastructure 事务实现中；事务范围由 application 决定。
- actor/context 契约只由 application 定义；`lib/auth` 与入口适配器只负责验证身份并构造该类型。
- Route 不出现 SQL、repository、事务控制和领域业务分支。
- 错误码到 HTTP status 的映射只存在于 `lib/http/errors.ts`。
- 同一业务规则只有一个 domain 实现，所有入口经 application 复用。
