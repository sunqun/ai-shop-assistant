export type AssistantMessageInput = {
  userid: string;
  query: string;
  idempotencyKey: string;
  taskId?: string;
  quote?: { quoteId: string; cartVersion: number };
};

export type AssistantMessagePort<TMessageResult> = {
  handle(input: AssistantMessageInput): Promise<TMessageResult>;
};
