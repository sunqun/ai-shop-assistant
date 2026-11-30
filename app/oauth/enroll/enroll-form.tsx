"use client";

import { useState } from "react";
import {
  generateEnrollmentCodeAction,
  registerClientAction,
} from "./actions";

export function EnrollForm() {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [redirectUri, setRedirectUri] = useState("http://localhost:8079/oauth/callback");
  const [credentials, setCredentials] = useState<{ clientId: string; clientSecret: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleGenerate() {
    setError("");
    setCredentials(null);
    setBusy(true);
    const res = await generateEnrollmentCodeAction();
    setBusy(false);
    if (res.ok) setCode(res.code ?? "");
    else setError(res.error);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setCredentials(null);
    setBusy(true);
    const res = await registerClientAction({ code, name, redirectUri });
    setBusy(false);
    if (res.ok) {
      setCredentials({ clientId: res.clientId ?? "", clientSecret: res.clientSecret ?? "" });
    } else {
      setError(res.error);
    }
  }

  return (
    <main style={{ padding: 24, maxWidth: 560 }}>
      <h1>登记 MCP 实例</h1>
      <p>演示页面：先生成一次性 enrollment code，再用它登记一个 MCP 客户端实例。</p>

      <section style={{ marginBottom: 24 }}>
        <h2>1. 生成 enrollment code</h2>
        <button type="button" onClick={handleGenerate} disabled={busy}>
          生成 code（10 分钟内有效）
        </button>
        {code && (
          <div style={{ marginTop: 12 }}>
            <div>enrollment code：</div>
            <code style={{ wordBreak: "break-all" }}>{code}</code>
          </div>
        )}
      </section>

      <section>
        <h2>2. 登记实例</h2>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            名称
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            redirect_uri
            <input value={redirectUri} onChange={(e) => setRedirectUri(e.target.value)} />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            enrollment code
            <input value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <button type="submit" disabled={busy || !code || !name || !redirectUri}>
            登记
          </button>
        </form>
      </section>

      {error && <p style={{ color: "#b00020" }}>{error}</p>}

      {credentials && (
        <section style={{ marginTop: 24, border: "1px solid #ccc", padding: 16 }}>
          <h2>登记成功</h2>
          <div>client_id：<code>{credentials.clientId}</code></div>
          <div>client_secret：<code>{credentials.clientSecret}</code></div>
          <p style={{ color: "#b00020" }}>
            client_secret 只显示一次，请立即保存到 ai-shop-mcp 的 .env。
          </p>
        </section>
      )}
    </main>
  );
}
