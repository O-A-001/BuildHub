"use client";

import React from "react";
import { AuthProvider } from "@buildhub/auth";
import { LocaleProvider } from "./locale";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>{children}</AuthProvider>
    </LocaleProvider>
  );
}
