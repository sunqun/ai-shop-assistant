export type AuthRetryRequest = { resume: () => void; cancel: () => void };
let recovery: ((request: AuthRetryRequest) => void) | undefined;
export function registerAuthRecovery(handler: (request: AuthRetryRequest) => void) {
  recovery = handler;
  return () => { if (recovery === handler) recovery = undefined; };
}
export function requestAuthRecovery(request: AuthRetryRequest): boolean {
  if (!recovery) return false;
  recovery(request);
  return true;
}
