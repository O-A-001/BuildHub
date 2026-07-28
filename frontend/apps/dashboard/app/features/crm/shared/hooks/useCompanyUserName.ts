"use client";

// Ном ба ҷои UUID барои майдонҳои «масъул» (`assigned_to`).
//
// *** КАМБУДИЕ, КИ ИН МОДУЛ МЕБАНДАД ***
// Serializer-ҳои CRM дар майдони `assigned_to` ТАНҲО идентификатори корбарро
// медиҳанд — ҳеҷ `assigned_to_name` вуҷуд надорад ва ҳеҷ гоҳ набуд. Саҳифаҳои
// тафсилот ҳамон қиматро БЕВОСИТА чоп мекарданд, бинобар ин корбар дар сатри
// «Масъул» сатри `83d1ed0d-9cc9-4988-86c3-fcff2d9194d7`-ро медид. Ин ҳамон
// камбудист, ки `LeadForm` барои тамос аллакай баста буд («корбар ба ҷои номи
// муштарӣ UUID-и хом медид») — вале барои корбарон ҳеҷ ҷо баста нашуда буд.
//
// *** ЧАРО РӮЙХАТИ ПУРРА, НА ДАРХОСТИ ЯККА ***
// `GET /memberships/` ҳамон рӯйхатест, ки ҳамаи интихобкунандаҳои `assigned_to`
// аллакай мегиранд (`loadCompanyUsers`), ва он хурд аст — даҳҳо сатр. Дархости
// алоҳида барои ҳар ID ҳам endpoint надорад ва ҳам дар ҷадвал N дархост медод.
// Натиҷа дар сатҳи модул кэш мешавад: як ширкат — як дархост барои тамоми
// сессия, ҳамон тавре ки `useCrmDictionaries` мекунад.

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { ApiClient } from "@buildhub/api-client";

/** Кэши сатҳи модул: `companyId -> (userId -> ном)`. */
const cache = new Map<string, Promise<ReadonlyMap<string, string>>>();

async function loadNames(client: ApiClient): Promise<ReadonlyMap<string, string>> {
  const page = await client.memberships({ page_size: 200 });
  const names = new Map<string, string>();
  for (const membership of page.results) {
    const label =
      membership.user.full_name === "" ? membership.user.email : membership.user.full_name;
    names.set(membership.user.id, label);
  }
  return names;
}

/** Кэшро тоза мекунад — барои тестҳо ва ҳангоми иваз шудани ширкат. */
export function clearCompanyUserNamesCache(): void {
  cache.clear();
}

export interface CompanyUserNames {
  /**
   * Номи намоёни корбар.
   *
   * То расидани ҷавоб ва барои ID-и номаълум худи ID бармегардад: ин ҳолати
   * ГУЗАРАНДА аст ва аз саҳифаи холӣ беҳтар — вале дигар ҳолати ДОИМӢ нест.
   */
  label: (userId: string | null) => string;
  loading: boolean;
}

/**
 * Луғати «ID-и корбар -> номи намоён» барои ширкати ҷорӣ.
 *
 * `fallback` он чизест, ки барои `null` бармегардад (одатан «Нишон дода
 * нашудааст»).
 */
export function useCompanyUserNames(fallback: string): CompanyUserNames {
  const { client, companyId } = useAuth();
  const [names, setNames] = useState<ReadonlyMap<string, string> | null>(null);
  const [loading, setLoading] = useState(true);

  // *** ЧАРО КЛИЕНТ ДАР `ref` АСТ, НА ДАР ВОБАСТАГӢ ***
  // `useAuth()` объекти навро дар ҳар render бармегардонад, бинобар ин
  // `client` ҳамчун вобастагӣ effect-ро БЕОХИР такрор мекард: ҳар давр
  // `setLoading(true)` мегузошт ва компонент ҳеҷ гоҳ ба ҳолати «тайёр»
  // намерасид. Ягона вобастагии МАЪНОДОР ширкат аст — маҳз ӯ рӯйхатро иваз
  // мекунад.
  const clientRef = useRef(client);
  clientRef.current = client;

  useEffect(() => {
    if (companyId === null || companyId === "") {
      setNames(null);
      setLoading(false);
      return;
    }
    let active = true;
    let pending = cache.get(companyId);
    if (pending === undefined) {
      pending = loadNames(clientRef.current);
      cache.set(companyId, pending);
    }
    setLoading(true);
    pending
      .then((resolved) => {
        if (!active) return;
        setNames(resolved);
        setLoading(false);
      })
      .catch(() => {
        // Номҳо иловагианд: агар дархост афтад, саҳифа бо ID кор мекунад ва
        // ҳеҷ ҳолати хато нишон дода намешавад.
        if (!active) return;
        cache.delete(companyId);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [companyId]);

  return {
    label: (userId: string | null): string => {
      if (userId === null || userId === "") return fallback;
      return names?.get(userId) ?? userId;
    },
    loading,
  };
}
