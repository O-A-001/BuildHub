"use client";

// Провайдерҳои решагии консол. Тартиб муҳим аст: `LocaleProvider` берун
// меистад, зеро `PlatformAuthProvider` метавонад матни хаторо тарҷума кунад,
// вале забон ҳеҷ гоҳ ба сессия вобаста нест.

import React from "react";
import { PlatformAuthProvider } from "./auth";
import { LocaleProvider } from "./locale";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LocaleProvider>
      <PlatformAuthProvider>{children}</PlatformAuthProvider>
    </LocaleProvider>
  );
}
