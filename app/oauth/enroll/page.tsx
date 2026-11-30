import Link from "next/link";
import { readSession } from "@/lib/auth/auth-server";
import { isOAuthAdmin } from "@/lib/auth/oauth-admin";
import { EnrollForm } from "./enroll-form";

export default async function EnrollPage() {
  const session = await readSession();
  if (!session) {
    return (
      <main style={{ padding: 24 }}>
        <h1>登记 MCP 实例</h1>
        <p>请先登录后再进行实例登记。</p>
        <Link href="/?login=1">去登录</Link>
      </main>
    );
  }
  if (!isOAuthAdmin(session.userid)) {
    return (
      <main style={{ padding: 24 }}>
        <h1>登记 MCP 实例</h1>
        <p>当前账号无实例登记权限。</p>
      </main>
    );
  }
  return <EnrollForm />;
}
