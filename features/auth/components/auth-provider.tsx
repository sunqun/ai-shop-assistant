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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [loginOpen, setLoginOpen] = useState(false);
  const pendingAuthRetry = useRef<AuthRetryRequest | null>(null);

  useEffect(() => {
    const unregister = registerAuthRecovery((request) => {
      pendingAuthRetry.current?.cancel();
      pendingAuthRetry.current = request;
      setLoginOpen(true);
    });
    return () => { unregister(); pendingAuthRetry.current?.cancel(); pendingAuthRetry.current = null; };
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
      return { success: true, data: result.data.user };
    },
    [resumePendingAuthRetry]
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
      return { success: true, data: result.data.user };
    },
    [resumePendingAuthRetry]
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
