import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
const requestIds = new AsyncLocalStorage<string>();
export function currentRequestId() { return requestIds.getStore() ?? randomUUID(); }
export function runWithRequestId<T>(requestId:string, work:()=>T):T { return requestIds.run(requestId,work); }
