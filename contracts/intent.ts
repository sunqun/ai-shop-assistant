import type { NumericSpecConstraint, ProductSearchIntent } from "./catalog";
export type DialogueAction =
  | "new_search"
  | "refine_search"
  | "fill_slot"
  | "confirm_order"
  | "cancel_task"
  | "query_status"
  | "analyze_reviews"
  | "chat"
  | "clarify";

export type IntentRouting = {
  layer: "rule" | "context" | "fallback";
  engine: "rules" | "state" | "llm";
  action: DialogueAction;
  confidence: number;
  reason: string;
  reviewMode?: "reuse" | "continue" | "refresh";
};

export type NumericDialogueSlot = {
  kind: "number";
  condition: string;
  attribute: string;
  operator: NumericSpecConstraint["operator"];
  unit: string;
  question: string;
};

export type ClarificationContext = {
  unresolvedRequired: string[];
  unresolvedPreferences: string[];
  pendingSlot?: NumericDialogueSlot;
};

export type DialogueSnapshot = ClarificationContext & {
  intent: ProductSearchIntent;
  routing?: IntentRouting;
};
