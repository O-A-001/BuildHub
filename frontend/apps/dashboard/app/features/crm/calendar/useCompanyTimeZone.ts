"use client";

// Минтақаи вақти ШИРКАТ барои ҳамаи экранҳои вақтдори CRM.
//
// *** ЧАРО ИН HOOK ***
// Тақвим, рӯйхати фаъолиятҳо ва рӯйхати намоишҳо бояд ЯК минтақаро истифода
// баранд, вагарна ҳамон вохӯрӣ дар ду экран ду сана мегирифт. Манбаи ягона
// `Company.timezone` аст ва он ТАНҲО дар `GET /companies/current/` мавҷуд аст
// (`/auth/me/` онро надорад).
//
// *** ДЕГРАДАТСИЯИ БОШУУРОНА ***
// Дархост иҷозати `company.view`-ро талаб мекунад. Агенти фурӯш метавонад онро
// надошта бошад — ва он гоҳ саҳифаи тақвим набояд ХАТО нишон диҳад: минтақаи
// браузер гирифта мешавад ва дар сарлавҳа ОШКОРО навишта мешавад, ки минтақаи
// ширкат дастрас нашуд. Пинҳон кардани ин ҳолат бадтарин вариант мебуд: корбар
// вақти нодурустро мебинад ва сабабашро намедонад.
//
// *** КЭШИ САТҲИ МОДУЛ ***
// Ҳамон қароре, ки дар `useCrmDictionaries`: минтақа ба ширкат баста аст ва дар
// як сессия тағйир намеёбад, вале се-чор экран онро мехоҳанд. Кэш аз дарахти
// компонентҳо вобаста нест ва ҳангоми ҳаракат байни саҳифаҳо гум намешавад.

import { useEffect, useState } from "react";
import type { ApiClient } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import { browserTimeZone, isValidTimeZone } from "./model";

/** Аз куҷо минтақа гирифта шуд. */
export type CrmTimeZoneSource = "company" | "browser";

export interface CrmTimeZoneState {
  /** Номи IANA, ҳамеша қимати ЭЪТИБОРНОК. */
  timeZone: string;
  source: CrmTimeZoneSource;
  /** То анҷоми дархост `true`; экранҳо минтақаи браузерро истифода мебаранд. */
  loading: boolean;
}

interface Resolved {
  timeZone: string;
  source: CrmTimeZoneSource;
}

/** Ширкат -> ваъдаи минтақа (як дархост дар як сессия). */
const cache = new Map<string, Promise<Resolved>>();

/** Танҳо барои тест ва барои иваз кардани ширкат. */
export function clearCompanyTimeZoneCache(companyId?: string | null): void {
  if (companyId === undefined || companyId === null) cache.clear();
  else cache.delete(companyId);
}

async function loadTimeZone(client: ApiClient): Promise<Resolved> {
  try {
    const settings = await client.crm.activities.calendarSettings();
    const value = settings.timezone;
    if (typeof value === "string" && isValidTimeZone(value)) {
      return { timeZone: value, source: "company" };
    }
  } catch {
    // 403 (иҷозат нест), 404 ё хатои шабака — ҳамааш як маъно доранд: минтақаи
    // ширкат ҳоло маълум нест. Ин ҳолати муқаррарии деградатсия аст ва хато ба
    // корбар нишон дода намешавад.
  }
  return { timeZone: browserTimeZone(), source: "browser" };
}

function getTimeZone(client: ApiClient, companyId: string): Promise<Resolved> {
  const cached = cache.get(companyId);
  if (cached !== undefined) return cached;
  const promise = loadTimeZone(client);
  cache.set(companyId, promise);
  return promise;
}

export function useCompanyTimeZone(): CrmTimeZoneState {
  const { client, companyId } = useAuth();

  // Қимати ибтидоӣ ҳамеша ЭЪТИБОРНОК аст — ҳеҷ экран бо сатри холӣ кор
  // намекунад ва ҳеҷ `Intl` бо минтақаи нодуруст партофта намешавад.
  const [state, setState] = useState<CrmTimeZoneState>(() => ({
    timeZone: browserTimeZone(),
    source: "browser",
    loading: true,
  }));

  useEffect(() => {
    if (companyId === null || companyId === "") {
      setState({ timeZone: browserTimeZone(), source: "browser", loading: false });
      return;
    }
    let alive = true;
    getTimeZone(client, companyId).then(
      (resolved) => {
        if (!alive) return;
        setState({ ...resolved, loading: false });
      },
      () => {
        if (!alive) return;
        setState({ timeZone: browserTimeZone(), source: "browser", loading: false });
      }
    );
    return () => {
      alive = false;
    };
  }, [client, companyId]);

  return state;
}
