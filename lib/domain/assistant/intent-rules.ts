import type { IntentResolution } from "./types";
export function isSearchResolution(resolution: IntentResolution): boolean {
  return (
    ["new_search", "refine_search", "fill_slot"].includes(
      resolution.routing.action
    ) &&
    resolution.routing.confidence >= 0.8
  );
}

