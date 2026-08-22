"use client";

// Феҳристи ширкатҳо — ЯГОНА ҷои табдили `company_id` ба НОМИ ширкат.
//
// *** МАСЪАЛАЕ, КИ ИН ФАЙЛ ҲАЛ МЕКУНАД ***
// `SupportSessionSerializer` ва `PlatformAuditEventSerializer` танҳо
// `company_id`-и хом мефиристанд — ҳеҷ майдони ном надоранд. Саҳифаҳо онро
// бо `shortId()` мебуриданд ва оператор дар ҷадвал «414d0c50…» мехонд.
// Ченкунии зинда: 81 чунин порча дар «Сессияҳои дастгирӣ» ва 51 дар «Аудит».
// Ин порча на ном аст, на идентификатори кориро — онро ҳатто нусхабардорӣ
// карда наметавонӣ.
//
// *** ЧАРО ҲАЛ ДАР МИЗОҶ АСТ, НА ДАР SERIALIZER ***
// Тағйири serializer қарордоди `openapi.yaml` ва тестҳои contract-ро мешиканад
// ва ба ҳар ҷавоб як JOIN илова мекунад. Ин ҷо бошад маълумот АЛЛАКАЙ дастрас
// аст: `GET /platform/companies/` ҳамон рӯйхати cross-tenant аст, ки консол
// ҳар рӯз мехонад, ва дарвозаи он `platform.company_view` мебошад — ҳақе, ки
// ҳар СЕ нақши платформа доранд (`PLATFORM_ROLE_PERMISSIONS`). Яъне феҳрист
// барои ҳар оператори консол дастрас аст, бе ягон ҳақи нав.
//
// *** ЧАРО НОКОМӢ ХОМӮШ АСТ ***
// Феҳрист ОРОИШИ намоиш аст, на маълумоти саҳифа. Агар он бор нашавад,
// ҷадвал бояд ҳамоно кор кунад ва идентификатори техникиро нишон диҳад —
// партофтани хатои сурх дар болои рӯйхати ПУРРА кор оператороро мебурид, дар
// ҳоле ки маълумоти асосӣ саҳеҳ аст.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { PlatformCompanyRow } from "@buildhub/types";
import { usePlatformAuth } from "../auth";

/**
 * Ҳадди рӯйхати феҳрист.
 *
 * Ин `page_size`-и НАМОИШ нест: феҳрист ба ҷадвал намеравад, балки танҳо
 * ҷадвали `id -> ном` ва рӯйхати интихобгар месозад. 200 ҳамон ҳадди болоии
 * `DefaultPageNumberPagination` аст; аз он зиёд гирифтан маънои чанд дархости
 * иловагӣ дар ҳар боркунии саҳифа дошт.
 */
const DIRECTORY_PAGE_SIZE = 200;

export interface CompanyDirectory {
  /** Ширкатҳо аз рӯи ном (барои интихобгар). */
  companies: readonly PlatformCompanyRow[];
  /**
   * `id -> ном`. Барои ID-и НОМАЪЛУМ `null` бармегардад — даъваткунанда
   * худаш қарор мегирад, ки ба ҷои он чӣ нишон диҳад. Сатри холӣ ё худи ID
   * баргардонидан ин ҷо доми тоза мебуд: саҳифа namefallback-и хомӯшро
   * ҳамчун «ном» чоп мекард.
   */
  nameOf: (company: string | null | undefined) => string | null;
  /** Феҳрист ҳанӯз бор мешавад (интихобгар бояд ғайрифаъол бошад). */
  loading: boolean;
  /** Феҳрист дастрас нашуд (масалан 403) — интихобгар ҷои худро ба матн медиҳад. */
  unavailable: boolean;
}

/**
 * Феҳристи ширкатҳоро як бор мегирад.
 *
 * Вобастагӣ танҳо `client` аст: он дар `PlatformAuthProvider` мемонад ва
 * ҳангоми вуруд/баромад иваз мешавад — маҳз ҳамон лаҳзаҳое, ки феҳрист бояд
 * аз нав хонда шавад.
 */
export function useCompanyDirectory(): CompanyDirectory {
  const { client } = usePlatformAuth();
  const [companies, setCompanies] = useState<readonly PlatformCompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      try {
        const data = await client.platform.companies.list({ page_size: DIRECTORY_PAGE_SIZE });
        if (cancelled) return;
        // Тартиб аз рӯи НОМ, на аз рӯи санаи сохт: интихобгар бо чашм хонда
        // мешавад ва оператор номро меҷӯяд, на «навтарин»-ро.
        setCompanies([...data.results].sort((a, b) => a.name.localeCompare(b.name)));
        setUnavailable(false);
      } catch {
        if (cancelled) return;
        setCompanies([]);
        setUnavailable(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client]);

  const index = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of companies) map.set(row.id, row.name);
    return map;
  }, [companies]);

  const nameOf = useCallback(
    (company: string | null | undefined): string | null =>
      company === null || company === undefined ? null : (index.get(company) ?? null),
    [index]
  );

  return { companies, nameOf, loading, unavailable };
}
