import { z } from "zod";
const text = z.preprocess(value => typeof value === "string" ? value : "", z.string());
const username = z.preprocess(value => typeof value === "string" ? value.trim() : "", z.string().min(1,"请输入用户名"));
export const loginRequestSchema = z.object({ username, password:text.pipe(z.string().min(1,"请输入用户名和密码")), authorizationConsent:z.unknown().transform(value=>value===true).default(false) });
export const registerRequestSchema = z.object({ username:username.pipe(z.string().max(191,"用户名过长")), password:text.pipe(z.string().min(8,"密码至少需要 8 个字符").max(128,"密码过长")), confirmPassword:text, authorizationConsent:z.unknown().transform(value=>value===true).default(false) }).refine(body=>body.password===body.confirmPassword,{message:"两次输入的密码不一致",path:["confirmPassword"]});
