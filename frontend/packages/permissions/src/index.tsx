"use client";

// UI permission gating. NOTE: this only hides/disables UI — the server is always
// authoritative (08-security/authorization-security.md, 09-frontend/permissions-ui.md).

import React from "react";
import { useAuth } from "@buildhub/auth";

export function useHasPermission(code: string): boolean {
  return useAuth().hasPermission(code);
}

export function PermissionGate({
  code,
  children,
  fallback = null,
}: {
  code: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const allowed = useAuth().hasPermission(code);
  return <>{allowed ? children : fallback}</>;
}
