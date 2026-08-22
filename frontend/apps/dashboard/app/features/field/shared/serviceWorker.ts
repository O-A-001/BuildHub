"use client";

// Сабти Service Worker ва идораи НАВСОЗӢ барои BuildHub Field (Phase 15).
//
// =============================================================================
// *** ЧАРО SW НАВБАТИ ОФЛАЙНРО ИДОРА КАРДА НАМЕТАВОНАД ***
// =============================================================================
//
// Ин муҳимтарин маҳдудияти меъмории тамоми модул аст ва он ошкоро навишта
// мешавад, то мавҷи баъдӣ вақтро ба роҳи баста сарф накунад.
//
// Модели сессия (`packages/auth/src/index.tsx`):
//   * `access` ТАНҲО дар хотираи модули JS-и САҲИФА зиндагӣ мекунад;
//   * `refresh` дар cookie-и HttpOnly аст;
//   * `access` ҳеҷ гоҳ ба localStorage/IndexedDB навишта НАМЕШАВАД.
//
// Service Worker раванди ҶУДОСТ. Ӯ ба хотираи саҳифа дастрасӣ НАДОРАД, яъне
// токени `access`-ро гирифта наметавонад. Аз ин бармеояд:
//
//   SW дархости API-и офлайнмондаро НАМЕТАВОНАД баъдтар такрор кунад —
//   ӯ онро бе сарлавҳаи `Authorization` мефиристод ва 401 мегирифт.
//
// Роҳи «SW худаш refresh кунад» низ баста аст: cookie-и HttpOnly ба SW
// мерасад, вале он гоҳ SW ба соҳиби мустақили сессия табдил меёфт — токени нав
// мегирифт, саҳифа аз он бехабар мемонд, ва ду навбати навсозии рақобаткунанда
// пайдо мешуданд (`token_refresh_reuse`-и backend маҳз ҳаминро мебандад).
//
// Хулоса: навбати офлайни амалҳо бояд дар САҲИФА бошад (`IndexedDB` + такрор
// ҳангоми бозгашти шабака, бо токени зиндаи ҳамон tab) — ин кори мавҷи баъдӣ
// аст. SW дар ин меъморӣ ТАНҲО барои shell-и офлайн ва навсозӣ масъул аст.
//
// =============================================================================

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { FIELD_PWA_SCOPE, FIELD_SW_URL } from "./constants";

/** Паёме, ки ба воркери интизор мефиристем, то ӯ ҷои кӯҳнаро гирад. */
export const FIELD_SW_SKIP_WAITING = "BHFL_SKIP_WAITING";

export interface FieldServiceWorkerState {
  /** Нусхаи нав боркунӣ шуд ва интизори иҷозат аст. */
  updateReady: boolean;
  /** Ба нусхаи нав мегузарад ва саҳифаро аз нав бор мекунад. */
  applyUpdate: () => void;
  /** Хабари навсозиро пинҳон мекунад (нусхаи нав ҳамоно интизор мемонад). */
  dismissUpdate: () => void;
}

/** Оё муҳит Service Worker-ро дастгирӣ мекунад? */
function serviceWorkerSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    "serviceWorker" in navigator
  );
}

/**
 * SW-ро сабт мекунад ва навсозиро пайгирӣ менамояд.
 *
 * *** ЧАРО ДОИРА ОШКОРО ДОДА МЕШАВАД ***
 * Файл дар `/sw.js` мехобад, яъне доираи ПЕШФАРЗи он `/` мебуд ва ҳар саҳифаи
 * dashboard таҳти назорати SW меафтод. `{ scope: "/field/" }` онро ба барномаи
 * майдонӣ маҳдуд мекунад. Ин иҷозат аст, зеро худи файл дар решаи боло аз
 * доира ҷойгир аст — сарлавҳаи `Service-Worker-Allowed` лозим НЕСТ.
 *
 * Диққат: доира САҲИФАҲОРО интихоб мекунад, на дархостҳоро. Саҳифаи
 * идорашавандаи `/field/*` ҳамаи дархостҳои худро (аз ҷумла `/_next/static/*`,
 * ки берун аз доира аст) аз SW мегузаронад — маҳз ҳамин кэши shell-ро имконпазир
 * мекунад ва айни замон bundle-и саҳифаҳои dashboard-ро берун мемонад.
 */
export function useFieldServiceWorker(): FieldServiceWorkerState {
  const [updateReady, setUpdateReady] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (!serviceWorkerSupported()) return;

    let cancelled = false;
    // Пас аз `SKIP_WAITING` браузер `controllerchange` медиҳад; саҳифа маҳз он
    // ҷо як бор аз нав бор мешавад. Парчам такрори ҳалқаро мебандад.
    let reloading = false;

    /**
     * *** ЧАРО «САҲИФА АЛЛАКАЙ ИДОРА МЕШУД» САНҶИДА МЕШАВАД — ИН ҶО ҲАР
     * АВВАЛИН КУШОДАНИ БАРНОМА ЯК БОР АЗ НАВ БОР МЕШУД ***
     *
     * `controllerchange` на танҳо ҳангоми НАВСОЗӢ меояд. Дар `activate`-и
     * `public/sw.js` `clients.claim()` даъват мешавад — маҳз он ҳамин ҳодисаро
     * дар АВВАЛИН насб низ медиҳад, вақте саҳифа кушода аст ва ҳанӯз ҳеҷ
     * контроллер надошт. Бе ин посбон `window.location.reload()` дар ҳамон
     * лаҳза кор мекард ва тамоми боркунӣ ДУ БОР рух медод.
     *
     * ЧЕНИ ЗИНДА (Chromium, стеки корӣ, профили тоза, як `goto`):
     *     /field/today  -> POST /auth/refresh/, GET /auth/me/,
     *                      POST /auth/refresh/, GET /auth/me/   (ду мавҷ)
     *     /projects     -> POST /auth/refresh/, GET /auth/me/    (як мавҷ)
     * ва `GET /api/v1/field/today/` низ ду бор мерафт.
     *
     * Зарари он на танҳо трафики дучанд дар шабакаи майдон аст: ҲАР боркунӣ
     * токени `refresh`-ро ГАРДИШ медиҳад, ва ду гардиши паиҳам маҳз ҳамон
     * ҳолати `token_refresh_reuse`-ро наздик мекунад, ки суити E2E-и майдонӣ
     * барои он `retries: 1` гузоштааст (`e2e/manual/field/photo-upload.spec.ts`).
     *
     * `hadController` дар лаҳзаи обуна гирифта мешавад: агар саҳифа аллакай
     * идора мешуд, ҳар `controllerchange`-и минбаъда маънои ЯК чизро дорад —
     * воркери НАВ ҷои кӯҳнаро гирифт, яъне маҳз ҳамон навсозие, ки барои он
     * боркунии дубора лозим аст. Ҷараёни «Нав кардан» бетағйир мемонад.
     */
    const hadController = navigator.serviceWorker.controller !== null;

    const onControllerChange = (): void => {
      if (!hadController) return;
      if (reloading) return;
      reloading = true;
      window.location.reload();
    };

    const track = (registration: ServiceWorkerRegistration): void => {
      // Нусхае, ки аллакай интизор аст (корбар tab-ро дер кушод).
      if (registration.waiting !== null && navigator.serviceWorker.controller !== null) {
        if (!cancelled) {
          setWaiting(registration.waiting);
          setUpdateReady(true);
        }
      }

      registration.addEventListener("updatefound", () => {
        const installing = registration.installing;
        if (installing === null) return;
        installing.addEventListener("statechange", () => {
          // `installed` + контроллери мавҷуд = маҳз НАВСОЗӢ, на насби якум.
          // Бе санҷиши контроллер ҳар боркунии аввал хабари «нусхаи нав» медод.
          if (
            installing.state === "installed" &&
            navigator.serviceWorker.controller !== null &&
            !cancelled
          ) {
            setWaiting(installing);
            setUpdateReady(true);
          }
        });
      });
    };

    navigator.serviceWorker
      .register(FIELD_SW_URL, { scope: FIELD_PWA_SCOPE })
      .then((registration) => {
        if (!cancelled) track(registration);
      })
      .catch(() => {
        // Сабти нашуда набояд барномаро вайрон кунад: SW «беҳбудӣ» аст, на
        // шарти кор. Дар `http://` бе `localhost` ё бе иҷозати корбар он
        // ҳамеша меафтад — ва барнома бояд ҳамоно кушода шавад.
      });

    navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
    return () => {
      cancelled = true;
      navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    if (waiting === null) {
      // Воркери интизор гум шуд (масалан браузер онро партофт) — боркунии оддӣ
      // ҳамоно нусхаи навро меорад.
      if (typeof window !== "undefined") window.location.reload();
      return;
    }
    waiting.postMessage({ type: FIELD_SW_SKIP_WAITING });
  }, [waiting]);

  const dismissUpdate = useCallback(() => setUpdateReady(false), []);

  return { updateReady, applyUpdate, dismissUpdate };
}

/**
 * Ҳолати ЛАҲЗАВИИ шабака — бе React, бе снапшот.
 *
 * *** ЧАРО ИН ФУНКСИЯ ҶУДО ВУҶУД ДОРАД ***
 * Ҳар қароре, ки корбарро ба ҷои дигар МЕБАРАД, бояд ҳақиқати ҳамон лаҳзаро
 * бипурсад, на қимати render-и гузаштаро. Дар як commit-и React эффекти
 * обунашавӣ ва эффекти гузариш паиҳам иҷро мешаванд, ва эффекти гузариш
 * қимати КӮҲНАи closure-ро мебинад. Маҳз ҳамин ҳолат дар тест ошкор шуд:
 * дастгоҳи офлайн ҳамоно як бор ба саҳифаи вуруд мерафт — яъне маҳз он чизе
 * рух медод, ки тамоми ин тарҳ барои пешгирии он сохта шудааст.
 */
export function isOnlineNow(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine;
}

function subscribeToNetwork(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/**
 * Ҳолати шабака барои НАМОИШ.
 *
 * *** ЧАРО `navigator.onLine` КИФОЯ НЕСТ, ВАЛЕ ҲАМОНО ИСТИФОДА МЕШАВАД ***
 * `navigator.onLine` танҳо мегӯяд, ки интерфейси шабака ФАЪОЛ аст — он Wi-Fi-и
 * бе интернет ё портали меҳмонхонаро «онлайн» мешуморад. Яъне `true`-и он
 * кафолат НЕСТ.
 *
 * Вале `false`-и он кафолат ҲАСТ: агар браузер мегӯяд шабака нест, он воқеан
 * нест. Маҳз ҳамин ҷиҳат ин ҷо истифода мешавад — барнома ҳолати офлайнро
 * ЭЪЛОН мекунад, вале ҳеҷ гоҳ дархостро аз рӯи он БОЗ НАМЕДОРАД. Дархости
 * воқеӣ ҳамеша меравад ва хатои шабака ҳақиқати ниҳоӣ мемонад.
 *
 * *** ЧАРО `useSyncExternalStore`, НА `useState` + `useEffect` ***
 * Бо `useState(true)` + синхронизатсия дар эффект қимати ДУРУСТ танҳо пас аз
 * render-и дуюм пайдо мешуд, ва ҳар эффекти ҳамон commit қимати `true`-и
 * дурӯғро мебинад. `useSyncExternalStore` қиматро аллакай дар render-и ЯКУМИ
 * мизоҷ медиҳад, ва аргументи сеюм (снапшоти сервер) ихтилофи hydration-ро
 * мебандад: дар сервер `navigator` умуман вуҷуд надорад.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribeToNetwork, isOnlineNow, () => true);
}
