"use client";

// Рӯйхатҳои ёрирасон: лоиҳаҳо ва корбарони ширкат.
//
// *** ЧАРО ОНҲО АЗ `ApiClient`-и УМУМӢ МЕОЯНД, НА АЗ ДОМЕНИ СОХТМОН ***
// Лоиҳа ва узвият ба Phase 1–2 тааллуқ доранд ва аллакай дар `ApiClient`
// ҳамчун методи оддӣ мавҷуданд (`client.projects()`, `client.memberships()`).
// Такрори онҳо дар домени сохтмон ду манбаи ҳақиқат месохт.
//
// *** ЧАРО НАБУДАНИ РӮЙХАТ ХАТО НЕСТ ***
// `/memberships/` иҷозати `membership.view`-ро талаб мекунад, ва прораб онро
// одатан НАДОРАД. Агар набудани рӯйхат ба хатои саҳифа табдил меёфт, саҳифаи
// вазифаҳо барои маҳз ҳамон корбароне намекушода мешуд, ки онро ҳар рӯз
// истифода мебаранд. Барои ҳамин `failed` парчами МУЛОЙИМ аст: интихобгар ба
// реҷаи «ID-ро дастӣ ворид кунед» мегузарад (ниг.
// `ConstructionAssigneePicker.loadFailed`).

import { useEffect, useRef, useState } from "react";
import type { Membership, Paginated, Project } from "@buildhub/types";
import type { ConstructionUserOption } from "../shared";

/** Варианти интихоби лоиҳа. */
export interface ProjectOption {
  id: string;
  /** `«Номи лоиҳа (КОД)»`; ҳеҷ гоҳ холӣ намемонад. */
  label: string;
}

/** Ҳолати рӯйхати ёрирасон. */
export interface LookupState<T> {
  options: readonly T[];
  loading: boolean;
  /** Рӯйхат бор нашуд (аксаран 403) — ин ХАТО нест, танҳо маҳдудият. */
  failed: boolean;
}

/** Клиенте, ки метавонад ин методҳоро дошта бошад. */
interface MaybeLookupClient {
  projects?: (params?: Record<string, string | number>) => Promise<Paginated<Project>>;
  memberships?: (params?: Record<string, string | number>) => Promise<Paginated<Membership>>;
}

/** Ҳадди рӯйхат: аз ин зиёд дар `<select>` ба ҳар ҳол пайдо кардан ғайриимкон аст. */
const LOOKUP_PAGE_SIZE = 200;

/**
 * Рӯйхати лоиҳаҳои ФАЪОЛ.
 *
 * `is_active: true` қасдан: лоиҳаи бойгонишуда дар интихобгари вазифаи НАВ
 * ҷой надорад, вале сатрҳои мавҷуда ба он истинод карда метавонанд — барои
 * ҳамин номи лоиҳа дар ҷадвал аз худи сатр (`project_name`) мебарояд, на аз
 * ҳамин рӯйхат.
 */
export function useProjectOptions(client: unknown, enabled = true): LookupState<ProjectOption> {
  const [state, setState] = useState<LookupState<ProjectOption>>({
    options: [],
    loading: enabled,
    failed: false,
  });

  // Дархост ЯК маротиба барои ҳар client: рӯйхати лоиҳаҳо дар як сессия
  // тағйир намеёбад ва такрори он дар ҳар render трафики бефоида месохт.
  const startedRef = useRef(false);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    const lookupClient = client as MaybeLookupClient | null;
    const loader = lookupClient?.projects;
    if (typeof loader !== "function") {
      setState({ options: [], loading: false, failed: true });
      return;
    }
    startedRef.current = true;
    let alive = true;
    // ДИҚҚАТ: `projects` методи `ApiClient` аст ва `this`-и худро талаб мекунад.
    // Ҷудо кардани он ба тағйирёбанда (`const loader = client.projects`) ва
    // даъвати оддии `loader(...)` `this`-ро гум мекунад — дар браузер
    // `Cannot read properties of undefined (reading 'getList')` мепартояд ва
    // тамоми саҳифа сафед мешавад. Бинобар ин ба худи client баста даъват мешавад.
    loader.call(lookupClient, { page: 1, page_size: LOOKUP_PAGE_SIZE, is_active: "true" }).then(
      (page) => {
        if (!alive) return;
        setState({
          options: page.results.map((row) => ({
            id: row.id,
            label: row.code ? `${row.name} (${row.code})` : row.name || row.id,
          })),
          loading: false,
          failed: false,
        });
      },
      () => {
        if (!alive) return;
        setState({ options: [], loading: false, failed: true });
      }
    );
    return () => {
      alive = false;
    };
  }, [client, enabled]);

  return state;
}

/**
 * Корбарони ширкат ҳамчун вариантҳои таъин.
 *
 * ДИҚҚАТ: ба сервер ID-и КОРБАР меравад, на ID-и узвият. `/memberships/` ҳарду
 * ID-ро дар як объект медиҳад ва маҳз ин ҷо хатои маъмул рух медиҳад — барои
 * ҳамин `option.id = row.user.id`.
 */
export function useUserOptions(
  client: unknown,
  enabled = true
): LookupState<ConstructionUserOption> {
  const [state, setState] = useState<LookupState<ConstructionUserOption>>({
    options: [],
    loading: enabled,
    failed: false,
  });

  const startedRef = useRef(false);

  useEffect(() => {
    if (!enabled || startedRef.current) return;
    const lookupClient = client as MaybeLookupClient | null;
    const loader = lookupClient?.memberships;
    if (typeof loader !== "function") {
      setState({ options: [], loading: false, failed: true });
      return;
    }
    startedRef.current = true;
    let alive = true;
    // Ниг. шарҳи `useProjectOptions`: метод бо client баста даъват мешавад, то
    // `this` гум нашавад ва саҳифа сафед нагардад.
    loader.call(lookupClient, { page: 1, page_size: LOOKUP_PAGE_SIZE, status: "active" }).then(
      (page) => {
        if (!alive) return;
        setState({
          options: page.results.map((row) => ({
            id: row.user.id,
            // Ном метавонад холӣ бошад — он гоҳ почта, ва дар охир ID.
            name: row.user.full_name || row.user.email || row.user.id,
            ...(row.job_title ? { role: row.job_title } : {}),
          })),
          loading: false,
          failed: false,
        });
      },
      () => {
        if (!alive) return;
        setState({ options: [], loading: false, failed: true });
      }
    );
    return () => {
      alive = false;
    };
  }, [client, enabled]);

  return state;
}

/** Номи корбар аз рӯи ID; сатри холӣ агар маълум набошад. */
export function userName(options: readonly ConstructionUserOption[], id: string | null): string {
  if (id === null || id === "") return "";
  return options.find((option) => option.id === id)?.name ?? "";
}
