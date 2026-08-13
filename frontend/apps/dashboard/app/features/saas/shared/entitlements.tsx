"use client";

// Снапшоти ИМКОНИЯТҲОи плани ширкат барои ҚАБАТИ НАМОИШ (Phase 11).
//
// =============================================================================
// ЧАРО ИН ҚАБАТ УМУМАН ЛОЗИМ АСТ
// =============================================================================
//
// Менюи `app/(protected)/layout.tsx` то ин ҷо ТАНҲО аз `hasPermission()` кор
// мекард. Иҷозат ва план ду чизи ТАМОМАН ҷудоянд: соҳиби ширкат ҲАМАИ
// иҷозатҳоро дорад, вале плани `starter` модули «Молия»-ро НАДОРАД. Натиҷаи
// амалӣ (сценарияи D-и Manual QA): корбар банди «Молия»-ро мебинад, ба он
// мезанад ва 403 `feature_not_available` мегирад. Ин банди МУРДА аст — меню
// ваъда медиҳад, backend рад мекунад.
//
// Ин провайдер снапшоти `GET /subscriptions/entitlements/`-ро ЯК бор мегирад
// ва ба меню имкон медиҳад бандҳои дар план набударо умуман насозад.
//
// =============================================================================
// FAIL-OPEN — ҚОИДАИ ОШКОР
// =============================================================================
//
// Ҳангоми БОР ва ҳангоми ХАТО `hasFeature()` ҳамеша `true` бармегардонад.
//
// Ин ҷо гейти АМНИЯТӢ НЕСТ. Дарвозаи ҳақиқӣ дар backend аст
// (`RequiresFeature` + `feature_not_available`), ва он ҳатто вақте кор мекунад,
// ки клиент ҳар чиро тахмин кунад. Аз ин рӯ хатогии ин қабат бояд ба тарафи
// «зиёдтар нишон додан» майл кунад:
//
//   * fail-CLOSED мебуд: ҳар боркунии сафҳа менюи ХОЛӢ нишон медод (як
//     дархости шабака дертар аз render аст) ва ҳар хатои шабака тамоми
//     навигатсияи ширкатро мекушт — корбар ба ҳеҷ модул рафта наметавонист;
//   * fail-OPEN: дар бадтарин ҳолат корбар банди мурдаро мебинад, яъне маҳз
//     ҳамон ҳолати ПЕШИНА — бадтар аз он намешавад.
//
// Ҳамин сабаб `useEntitlements()` берун аз провайдер низ намепартояд: он
// снапшоти fail-open бармегардонад. Набудани провайдер набояд саҳифаи
// корбарро сафед кунад.

import { createContext, useCallback, useContext, useMemo } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import type { EntitlementSnapshot } from "@buildhub/types";
import { useSaasQuery } from "./hooks";

export interface SaasEntitlementState {
  /** `{<коди имконият>: bool}` — АЙНАН харитаи сервер; холӣ то боршавӣ. */
  features: Record<string, boolean>;
  /** Коди плани ҷорӣ; сатри холӣ барои ширкати бе обуна ё то боршавӣ. */
  planCode: string;
  /** Ҳолати обуна (`active`, `trialing`, …); сатри холӣ то боршавӣ. */
  status: string;
  isActive: boolean;
  loading: boolean;
  error: unknown;
  /** Снапшотро аз нав мегирад — пас аз ТАҒЙИРИ ПЛАН ҳатмист. */
  reload: () => void;
  /**
   * Оё имконият дар плани ҷорӣ фаъол аст?
   *
   * То омадани снапшот ва ҳангоми хато — ҳамеша `true` (ниг. FAIL-OPEN боло).
   * Коди дар снапшот НАБУДА низ `true` мегирад: реестри backend метавонад аз
   * рӯйхати клиент пеш равад ва «коди нав = баста» бандҳои тозаро пинҳон
   * мекард.
   */
  hasFeature: (code: string) => boolean;
}

/** Ҳолати fail-open: то он даме ки снапшот НЕСТ, ҳама чиз кушода аст. */
const FAIL_OPEN: SaasEntitlementState = {
  features: {},
  planCode: "",
  status: "",
  isActive: false,
  loading: false,
  error: null,
  reload: () => undefined,
  hasFeature: () => true,
};

const EntitlementContext = createContext<SaasEntitlementState | null>(null);

export interface SaasEntitlementProviderProps {
  children: ReactNode;
}

/**
 * Як маротиба дар решаи барнома васл мешавад (`app/providers.tsx`).
 *
 * Дархост ТАНҲО вақте меравад, ки сессия тайёр бошад (`me` ва `companyId`):
 * саҳифаҳои `/login` ва `/select-company` ҳанӯз ширкат надоранд ва дархост
 * ҳатман 401/400 мегирифт — яъне як хатои бемаънӣ дар ҳар кушодани барнома.
 */
export function SaasEntitlementProvider({ children }: SaasEntitlementProviderProps) {
  const { client, me, companyId } = useAuth();

  const ready = me !== null && companyId !== null && companyId !== "";

  // Функсияи `async`: агар `client.saas` дар муҳити тест мавҷуд набошад,
  // партофтани ҲАМЗАМОН ба rejection табдил меёбад ва ба `useEffect`-и
  // `useSaasQuery` намерасад — саҳифа намешиканад, танҳо fail-open мемонад.
  const query = useSaasQuery<EntitlementSnapshot>(
    async () => client.saas.subscription.entitlements(),
    { enabled: ready, deps: [companyId ?? ""] }
  );

  const { data, error, loading, reload } = query;

  const hasFeature = useCallback(
    (code: string): boolean => {
      if (data === null) return true;
      const value = data.features[code];
      return value === undefined ? true : value;
    },
    [data]
  );

  const value = useMemo<SaasEntitlementState>(
    () => ({
      features: data?.features ?? {},
      planCode: data?.plan_code ?? "",
      status: data?.status ?? "",
      isActive: data?.is_active ?? false,
      loading,
      error,
      reload,
      hasFeature,
    }),
    [data, error, hasFeature, loading, reload]
  );

  return <EntitlementContext.Provider value={value}>{children}</EntitlementContext.Provider>;
}

/**
 * Снапшоти имкониятҳои плани ҷорӣ.
 *
 * Берун аз провайдер снапшоти fail-open бармегардад (ҳама `true`) — ниг.
 * эзоҳи болои файл: ин қабат UX аст, на амният.
 */
export function useEntitlements(): SaasEntitlementState {
  return useContext(EntitlementContext) ?? FAIL_OPEN;
}
