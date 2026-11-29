import type { OrderToolOutput, WebOrderToolOutput } from "@/lib/mcp/types";

export type SubmitWebOrderInput = {
  userid: string;
  cartVersion: number;
  quoteId: string;
  idempotencyKey: string;
};

export type SubmitAiOrderInput = SubmitWebOrderInput & {
  mcpAuthorized?: boolean;
};

export type OrderSubmissionPort = {
  submitWebOrder(input: SubmitWebOrderInput): Promise<WebOrderToolOutput>;
  submitAiOrder(input: SubmitAiOrderInput): Promise<OrderToolOutput>;
};
