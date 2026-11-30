const subscribers = new Set<() => void>();
export function subscribeCartChanges(listener: () => void) {
  subscribers.add(listener);
  return () => { subscribers.delete(listener); };
}
export function invalidateCart() { for (const listener of subscribers) listener(); }
