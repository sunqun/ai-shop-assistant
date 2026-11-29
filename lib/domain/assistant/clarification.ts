import type { NumericDialogueSlot } from "@/lib/domain/catalog/types";
export type { NumericDialogueSlot } from "@/lib/domain/catalog/types";

export type ClarificationContext = {
  unresolvedRequired: string[];
  unresolvedPreferences: string[];
  pendingSlot?: NumericDialogueSlot;
};
