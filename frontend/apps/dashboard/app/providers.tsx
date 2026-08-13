"use client";

import React from "react";
import { AuthProvider } from "@buildhub/auth";
import { LocaleProvider } from "./locale";
import { SaasEntitlementProvider } from "./features/saas/shared/entitlements";

// *** ЧАРО `SaasEntitlementProvider` МАҲЗ ИН ҶО ***
// Снапшоти плани ширкат ЯК дархост аст ва ба ҲАМАИ саҳифаҳо тааллуқ дорад
// (меню, гейти саҳифа, огоҳии ҳудуд). Дар `(protected)/layout.tsx` васл кардани
// он мумкин набуд: худи ҳамон layout `useEntitlements()`-ро даъват мекунад —
// компонент наметавонад аз контексти худаш бихонад. Дар дохили `AuthProvider`
// меистад, зеро дархост ба `client` ва сессия ниёз дорад.
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <LocaleProvider>
      <AuthProvider>
        <SaasEntitlementProvider>{children}</SaasEntitlementProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
