意图识别在 `lib/intent/` 下，统一入口是 [router.ts](file:///c:/document/ai-shop/lib/intent/router.ts) 的 `resolveAssistantIntent()`，经 [index.ts](file:///c:/document/ai-shop/lib/intent/index.ts) 对外导出。

## 调用入口

- [lib/intent/index.ts](file:///c:/document/ai-shop/lib/intent/index.ts#L1-L4)：模块唯一公开出口，导出 `resolveAssistantIntent`、`isSearchResolution` 等，业务层不允许绕过它直接调内部实现。
- [lib/intent/type.ts](file:///c:/document/ai-shop/lib/intent/type.ts#L1-L20)：类型统一 re-export 自 `lib/domain/assistant/types.ts`（`IntentResolution`、`IntentRouting`、`DialogueContext` 等）。

## 核心识别链（确定性从高到低，命中即短路）

主流程在 [router.ts#L50-L127](file:///c:/document/ai-shop/lib/intent/router.ts#L50-L127)，归一化文本后按五层解析：

1. **精确命令规则** → [routeExactCommand](file:///c:/document/ai-shop/lib/intent/rules.ts#L8-L22)，词表在 [commands.ts](file:///c:/document/ai-shop/lib/intent/commands.ts#L15-L74)（`确认下单/取消/查询进度/看评论` 等，`matchExactCommand`）。
2. **可信上下文规则** → [context.ts](file:///c:/document/ai-shop/lib/intent/context.ts#L25-L70) 的 `resolveSearchContext`：补数字槽位、`再便宜一点` 压价格上限，纯状态机不经过 LLM。
3. **商品名/别名唯一匹配** → [routeExactCatalogSubject](file:///c:/document/ai-shop/lib/intent/rules.ts#L25-L59)：依赖 catalog 端口 `findExactSubject`，剥离 `买/找/有没有` 前缀后唯一命中才发新搜索。
4. **模型结构化解析兜底** → [model-parser.ts](file:///c:/document/ai-shop/lib/intent/model-parser.ts#L12-L61) 的 `parseModelIntent`，一次调用同时判断动作 + 提取搜索条件，用 `AbortSignal.timeout(12_000)`、`temperature: 0`、强制 `toolChoiceName`。
5. **统一后处理** → [guardSearchConstraints](file:///c:/document/ai-shop/lib/intent/router.ts#L32-L47)（预算上下限冲突、数值约束冲突）+ [mergeIntent](file:///c:/document/ai-shop/lib/intent/intent-utils.ts#L36-L84)（补充搜索合并历史）。

## 模型层内部

- [model-schema.ts](file:///c:/document/ai-shop/lib/intent/model-schema.ts#L55-L128)：Zod schema `intentArgsSchema`（action/confidence 必填）+ `intentTool`（function calling 定义，`execute` 里 `parse` + `normalizeIntent`）。
- [prompt.ts](file:///c:/document/ai-shop/lib/intent/prompt.ts#L4-L55)：`buildIntentSystemPrompt`，注入可信任务上下文，明确动作边界、指代消解、实体抽取、edits 规则。
- LLM 调用走 [lib/llm](file:///c:/document/ai-shop/lib/llm/index.ts) 的 `createLLMFromEnv()` → `invoke`。

## 模型输出的校验（只在 new_search/refine_search 时执行）

- [search-constraints.ts](file:///c:/document/ai-shop/lib/intent/search-constraints.ts#L128-L207) `validateConstraintEvidence`：核对数值条件是否与原文一致、属性归属、否定语义。
- [purchase-quantity.ts](file:///c:/document/ai-shop/lib/intent/purchase-quantity.ts#L9-L56) `validatePurchaseQuantity`：只从原文核实明确件数（1–99），不从金额/规格数字猜。
- [intent-edits.ts](file:///c:/document/ai-shop/lib/intent/intent-edits.ts#L8-L17) `validateIntentEdits`：edits 的 evidence 必须逐字出现在原文且含撤销/纠错语义。

## 辅助

- [intent-utils.ts](file:///c:/document/ai-shop/lib/intent/intent-utils.ts#L9-L33)：`emptyIntent` / `isEmptyIntent`；[makeIntentSummary](file:///c:/document/ai-shop/lib/intent/intent-utils.ts#L87-L114) 把意图压成下一轮 LLM 历史摘要。
- [intent-rules.ts](file:///c:/document/ai-shop/lib/domain/assistant/intent-rules.ts#L1-L9)：`isSearchResolution`（判定 `new_search/refine_search/fill_slot` 且置信度 ≥ 0.8），路由与业务准入共用。

关键约束：识别只返回决策和搜索条件，**不执行交易、不查订单、不分析评论**；模型分类（确认/取消）只是建议，真正执行仍由服务端状态机决定。