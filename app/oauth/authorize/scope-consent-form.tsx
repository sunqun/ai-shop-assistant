"use client";

import { useState } from "react";

export type ScopeOption = { value: string; label: string; granted?: boolean };

export function ScopeConsentForm({
  clientName,
  scopes,
  clientId,
  redirectUri,
  state,
  codeChallenge,
  denyUrl,
  showGrantStatus = false,
}: {
  clientName: string;
  scopes: ScopeOption[];
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  denyUrl: string;
  showGrantStatus?: boolean;
}) {
  const grantedScopes = scopes.filter((s) => s.granted);
  const pendingScopes = scopes.filter((s) => !s.granted);

  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(pendingScopes.map((s) => s.value)),
  );

  const toggle = (value: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  };

  const canSubmit = pendingScopes.length === 0 || selected.size > 0;

  return (
    <main style={{ padding: 24, maxWidth: 480 }}>
      <h1>授权「{clientName}」</h1>
      <p>请选择授予该应用的权限：</p>
      <form method="POST" action="/api/oauth/authorize">
        <input type="hidden" name="client_id" value={clientId} />
        <input type="hidden" name="redirect_uri" value={redirectUri} />
        <input type="hidden" name="state" value={state} />
        <input type="hidden" name="code_challenge" value={codeChallenge} />
        <ul style={{ listStyle: "none", padding: 0 }}>
          {grantedScopes.map((scope) => (
            <li key={scope.value} style={{ marginBottom: 8 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input type="hidden" name="scope" value={scope.value} />
                <input type="checkbox" defaultChecked disabled />
                <span>{scope.label}</span>
                <span style={{ color: "#666", fontSize: 12 }}>（已授权）</span>
              </label>
            </li>
          ))}
          {pendingScopes.map((scope) => (
            <li key={scope.value} style={{ marginBottom: 8 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <input
                  type="checkbox"
                  name="scope"
                  value={scope.value}
                  checked={selected.has(scope.value)}
                  onChange={() => toggle(scope.value)}
                />
                <span>{scope.label}</span>
                {showGrantStatus && (
                  <span style={{ color: "#666", fontSize: 12 }}>（新增）</span>
                )}
              </label>
            </li>
          ))}
        </ul>
        {!canSubmit && (
          <p style={{ color: "#b00020" }}>请至少选择一项权限。</p>
        )}
        <button type="submit" disabled={!canSubmit}>
          同意
        </button>
      </form>
      <a href={denyUrl}>拒绝</a>
    </main>
  );
}
