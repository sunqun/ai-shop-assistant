import "server-only";
import { randomUUID } from "node:crypto";
import { runWithRequestId } from "./request-context";
export function withRequestContext<Args extends unknown[]>(handler:(...args:Args)=>Promise<Response>) {
  return async (...args:Args):Promise<Response> => {
    const requestId=randomUUID();
    return runWithRequestId(requestId, async()=>{
      const response=await handler(...args);
      response.headers.set("x-request-id",requestId);
      if(response.status>=400 && response.headers.get("content-type")?.includes("application/json")) {
        const payload:unknown=await response.clone().json().catch(()=>null);
        if(payload && typeof payload==="object" && !Array.isArray(payload)) {
          const headers=new Headers(response.headers);
          headers.delete("content-length");
          return Response.json({...payload,requestId},{status:response.status,headers});
        }
      }
      return response;
    });
  };
}
