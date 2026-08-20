"use client";

import React from "react";
import { AuthProvider } from "@buildhub/auth";
import { LocaleProfileSync, LocaleProvider } from "./locale";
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
        {/*
          *** ЧАРО `LocaleProfileSync` ИН ҶО, ДОХИЛИ `AuthProvider` ***
          Забони интерфейс акнун ба профили корбар низ навишта мешавад
          (`PATCH /auth/me/preferences/`), вале худи `LocaleProvider` БЕРУН аз
          сессия меистад — саҳифаи вуруд ва барқарорсозии парол ҳам тарҷума
          мехоҳанд. Ин компонент ҳамон пул аст: вай `useAuth()`-ро дошта
          метавонад ва функсияи навиштро ба provider медиҳад. Бе он ҳеҷ чиз
          намешиканад — забон танҳо дар `localStorage` мемонад.
        */}
        <LocaleProfileSync />
        <SaasEntitlementProvider>{children}</SaasEntitlementProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
