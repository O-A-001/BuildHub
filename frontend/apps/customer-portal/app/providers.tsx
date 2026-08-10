"use client";

// Провайдерҳои решагии портал. Тартиб муҳим аст: `LocaleProvider` берун
// меистад, зеро `CustomerAuthProvider` метавонад дар оянда матни хаторо
// тарҷума кунад, вале забон ҳеҷ гоҳ ба сессия вобаста нест.

import React from "react";
import { CustomerAuthProvider } from "./auth";
import { LocaleProvider } from "./locale";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LocaleProvider>
      <CustomerAuthProvider>{children}</CustomerAuthProvider>
    </LocaleProvider>
  );
}
