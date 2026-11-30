export type ToastType = "success" | "error" | "info";
export type ToastMessage = { id: string; type: ToastType; message: string };
const listeners = new Set<(message: ToastMessage) => void>();
export function subscribeToasts(listener: (message: ToastMessage) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function showToast(message: string, type: ToastType = "error") {
  if (typeof window === "undefined") return;
  const toast = { id: crypto.randomUUID(), type, message };
  for (const listener of listeners) listener(toast);
}
