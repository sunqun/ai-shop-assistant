// 将本模块标记为「仅服务端」：构建时若被客户端组件引用会直接报错，
// 防止 session 存储、数据库查询、LLM 调用等 Node 专属能力被打进浏览器 bundle。
import "server-only";
import { createAssistantSearchUseCase } from "@/lib/application/assistant/search-products";
import { resolveAssistantIntent } from "@/lib/intent";
import {
  appendTurn,
  getOrCreateSession,
  updateSessionContext,
} from "@/lib/infrastructure/assistant/session-store";
import { catalogUseCases } from "./catalog";

// 组合层：把「搜索用例」所需的端口（会话存储、意图识别、商品搜索）与真实实现装配在一起。
// 上层（Route Handler / API）只依赖这个单例，不接触具体基础设施。
export const assistantSearchUseCase = createAssistantSearchUseCase({
  // 会话状态：内存态，负责读取/创建会话、追加对话轮次、更新任务上下文。
  session: { getOrCreateSession, appendTurn, updateSessionContext },
  // 意图识别：统一走 lib/intent 入口，同时注入 catalog 端口，供「商品名/别名唯一匹配」规则使用。
  resolveIntent: (query, history, context) =>
    resolveAssistantIntent(query, history, context, { catalog: catalogUseCases }),
  searchCatalog: async (input) => {
    // includeAlternatives 时走购物助手搜索（可能附带候选推荐），否则走普通分页搜索。
    const result = input.includeAlternatives
      ? await catalogUseCases.searchForShoppingAssistant(input.intent)
      : await catalogUseCases.searchForAssistant(input.intent, input.pageSize, input.cursor);
    // 把底层返回的 clarificationData 重命名为上层约定的 clarificationContext 字段。
    const { clarificationData, ...data } = result;
    return {
      ...data,
      ...(clarificationData ? { clarificationContext: clarificationData } : {}),
    };
  },
});
