"use client";

// Client-side auth/session context. Tokens live in localStorage for the SPA
// dashboard (defense-in-depth still lives on the server: every request is
// re-authorized). The server remains authoritative for all permissions.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { ApiClient, type Tokens } from "@buildhub/api-client";
import type { MeResponse } from "@buildhub/types";

const ACCESS_KEY = "bh.access";
const REFRESH_KEY = "bh.refresh";
const COMPANY_KEY = "bh.company";

function read(key: string): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(key);
}
function write(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  if (value === null) window.localStorage.removeItem(key);
  else window.localStorage.setItem(key, value);
}

export interface AuthState {
  me: MeResponse | null;
  loading: boolean;
  companyId: string | null;
  client: ApiClient;
  login: (identifier: string, password: string, totp?: string) => Promise<void>;
  selectCompany: (companyId: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<MeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [companyId, setCompanyId] = useState<string | null>(null);

  const client = useMemo(
    () =>
      new ApiClient({
        getTokens: () => ({ access: read(ACCESS_KEY), refresh: read(REFRESH_KEY) }),
        setTokens: (t: Tokens) => {
          write(ACCESS_KEY, t.access);
          write(REFRESH_KEY, t.refresh);
        },
        companyId: () => read(COMPANY_KEY),
      }),
    []
  );

  const refreshMe = useCallback(async () => {
    if (!read(ACCESS_KEY)) {
      setMe(null);
      setLoading(false);
      return;
    }
    try {
      setMe(await client.me());
    } catch {
      setMe(null);
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    setCompanyId(read(COMPANY_KEY));
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(
    async (identifier: string, password: string, totp?: string) => {
      const res = await client.login(identifier, password, totp);
      write(ACCESS_KEY, res.access);
      write(REFRESH_KEY, res.refresh);
      await refreshMe();
    },
    [client, refreshMe]
  );

  const selectCompany = useCallback(
    async (id: string) => {
      const res = await client.selectCompany(id);
      write(ACCESS_KEY, res.access);
      write(COMPANY_KEY, id);
      setCompanyId(id);
      await refreshMe();
    },
    [client, refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await client.logout();
    } catch {
      /* ignore */
    }
    write(ACCESS_KEY, null);
    write(REFRESH_KEY, null);
    write(COMPANY_KEY, null);
    setCompanyId(null);
    setMe(null);
  }, [client]);

  const hasPermission = useCallback(
    (code: string) => Boolean(me?.permissions.includes(code)),
    [me]
  );

  const value: AuthState = {
    me,
    loading,
    companyId,
    client,
    login,
    selectCompany,
    logout,
    hasPermission,
    refreshMe,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
