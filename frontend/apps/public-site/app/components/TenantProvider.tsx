"use client";

// Контексти tenant барои компонентҳои клиентӣ: bootstrap, locale-и ҷорӣ,
// префикси роҳ (`/c/<slug>` ё холӣ) ва тарҷумони калидҳои системавӣ.
//
// Забон дар сайти оммавӣ аз СЕГМЕНТИ URL меояд (на аз localStorage, мисли
// dashboard): ҳар саҳифа бо забонаш SSR мешавад ва SEO/hreflang дуруст кор
// мекунад. Cookie `bh.public.locale` танҳо барои redirect-и аввалини
// middleware хизмат мекунад.

import React, { createContext, useContext, useMemo } from "react";
import { translate, type Locale } from "@buildhub/i18n";

import type { SiteBootstrap } from "../../lib/types";

export interface TenantContextValue {
  bootstrap: SiteBootstrap;
  locale: Locale;
  /** Префикси роҳ барои сохтани истинодҳои дохилӣ. */
  prefix: string;
  /** Тарҷумони калидҳои системавии `public.*`. */
  t: (key: string) => string;
}

const TenantContext = createContext<TenantContextValue | null>(null);

export interface TenantProviderProps {
  bootstrap: SiteBootstrap;
  locale: Locale;
  prefix?: string;
  children: React.ReactNode;
}

export function TenantProvider({
  bootstrap,
  locale,
  prefix = "",
  children,
}: TenantProviderProps): React.ReactElement {
  const value = useMemo<TenantContextValue>(
    () => ({ bootstrap, locale, prefix, t: (key: string) => translate(locale, key) }),
    [bootstrap, locale, prefix]
  );
  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>;
}

export function useTenant(): TenantContextValue {
  const context = useContext(TenantContext);
  if (!context) throw new Error("useTenant бояд дар дохили <TenantProvider> истифода шавад");
  return context;
}

/**
 * Префикси роҳ БЕ талаби провайдер (`""` вақте контекст нест).
 *
 * *** ЧАРО ВАРИАНТИ «НАРМ» ЛОЗИМ ШУД ***
 * `useTenant()` набудани провайдерро ҳамчун ХАТО мешуморад — ва ин барои
 * саҳифаҳои оддии домен дуруст аст. Вале экранҳои СИСТЕМАВӢ (`not-found.tsx`,
 * `error.tsx`) маҳз он ҷое render мешаванд, ки чизе аллакай нодуруст рафтааст,
 * ва партофтани хатои дуюм дар экрани хато корбарро ба саҳифаи сафед мебарорад.
 * Онҳо префиксро БЕҲТАР мекунанд (истиноди дуруст), вале ба он ВОБАСТА нестанд.
 */
export function useTenantPrefix(): string {
  return useContext(TenantContext)?.prefix ?? "";
}
