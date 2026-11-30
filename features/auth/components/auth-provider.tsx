"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RequestResult } from "@/lib/client/request";
import { AuthContext } from "../context";
import { LoginDialog } from "./login-dialog";
import type { AuthUser } from "../types";
import {
  authorizeRequest,
  fetchSessionRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
} from "../client/api";

import { registerAuthRecovery, type AuthRetryRequest } from "@/lib/client/auth-recovery";

// 仅允许同源相对路径，防止开放重定向：拒绝反斜杠（会被浏览器规范化为 /），
// 并用 URL 解析后比较 origin，避免 // 等可改变解析结果的输入。
function safeReturnTo(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const resolved = new URL(value, window.location.origin);
    if (resolved.origin !== window.location.origin) return null;
  } catch {
    return null;
  }
  return value;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const pendingAuthRetry = useRef<AuthRetryRequest | null>(null);
  const returnToRef = useRef<string | null>(null);

  useEffect(() => {
    const unregister = registerAuthRecovery((request) => {
      pendingAuthRetry.current?.cancel();
      pendingAuthRetry.current = request;
      setLoginOpen(true);
    });
    return () => { unregister(); pendingAuthRetry.current?.cancel(); pendingAuthRetry.current = null; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("login") === "1") setLoginOpen(true);
    returnToRef.current = safeReturnTo(params.get("returnTo"));
  }, []);

  const redirectToReturnTo = useCallback(() => {
    const returnTo = returnToRef.current;
    returnToRef.current = null;
    if (returnTo) window.location.href = returnTo;
  }, []);

  const closeLogin = useCallback(() => {
    pendingAuthRetry.current?.cancel();
    pendingAuthRetry.current = null;
    setLoginOpen(false);
  }, []);

  const resumePendingAuthRetry = useCallback(() => {
    const request = pendingAuthRetry.current;
    pendingAuthRetry.current = null;
    request?.resume();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchSessionRequest()
      .then((result) => {
        if (cancelled) return;
        if (result.success) setUser(result.data.user);
        else setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(
    async (
      username: string,
      password: string,
      authorizationConsent: boolean
    ): Promise<RequestResult<AuthUser>> => {
      const result = await loginRequest(username, password, authorizationConsent);
      if (!result.success) return result;
      setUser(result.data.user);
      setLoginOpen(false);
      resumePendingAuthRetry();
      redirectToReturnTo();
      return { success: true, data: result.data.user };
    },
    [resumePendingAuthRetry, redirectToReturnTo]
  );

  const register = useCallback(
    async (
      username: string,
      password: string,
      confirmPassword: string,
      authorizationConsent: boolean
    ): Promise<RequestResult<AuthUser>> => {
      const result = await registerRequest(
        username,
        password,
        confirmPassword,
        authorizationConsent
      );
      if (!result.success) return result;
      setUser(result.data.user);
      setLoginOpen(false);
      resumePendingAuthRetry();
      redirectToReturnTo();
      return { success: true, data: result.data.user };
    },
    [resumePendingAuthRetry, redirectToReturnTo]
  );

  const logout = useCallback(async (): Promise<RequestResult<void>> => {
    const result = await logoutRequest();
    if (result.success) setUser(null);
    return result;
  }, []);

  const authorize = useCallback(async (): Promise<RequestResult<AuthUser>> => {
    const result = await authorizeRequest();
    if (!result.success) return result;
    setUser(result.data.user);
    return { success: true, data: result.data.user };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        loginOpen,
        openLogin: () => setLoginOpen(true),
        closeLogin,
        login,
        register,
        logout,
        authorize,
      }}
    >
      {children}
      <LoginDialog />
    </AuthContext.Provider>
  );
}
