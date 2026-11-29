import type { DialogueSnapshot } from "@/lib/intent/type";
import type { OrderToolOutput } from "@/lib/mcp/types";
import type { ShoppingTaskData } from "@/lib/shop-task/shopping-task-types";

export type ShoppingTaskPreparationInput = {
  userid: string;
  query: string;
  dialogue?: DialogueSnapshot;
  control: {
    shoppingTaskId: string;
    signal: AbortSignal;
    beforeTool: (phase?: "searching" | "selecting" | "reconciling" | "quoting") => Promise<void>;
    onProgress: (data: ShoppingTaskData) => Promise<void>;
    cartIdempotencyKey: string;
  };
};

export type ShoppingTaskOperations = {
  runPreparation(input: ShoppingTaskPreparationInput): Promise<{
    status: string;
    message: string;
  }>;
  submitOrder(input: {
    userid: string;
    cartVersion: number;
    quoteId: string;
    idempotencyKey: string;
  }): Promise<OrderToolOutput>;
  createPaymentLink(input: {
    userid: string;
    productId: string;
    quantity: number;
    linkId: string;
  }): Promise<{ urlToken: string }>;
};
