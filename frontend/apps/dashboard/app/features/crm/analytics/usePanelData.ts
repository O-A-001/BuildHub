"use client";

// Хониши ЯК ҳисоботи таҳлил.
//
// Ҳашт панел ҳамон қолабро доранд: «филтрҳоро гир, як `GET` бифирист, аз ҷавоби
// кӯҳна муҳофизат кун». Ин ҷо он ЯК бор навишта мешавад.
//
// *** МУҲОФИЗАТ АЗ ҶАВОБИ КӮҲНА ***
// Он комилан ба `useCrmQuery` вогузор шудааст: он ҳисобкунаки навбат дорад ва
// ҷавоби дархости кӯҳнаро ба state НАМЕГУЗОРАД. Ин барои таҳлил муҳимтар аз
// рӯйхат аст — корбар давраро зуд иваз мекунад ва ду дархост ҳамзамон дар
// парвозанд; ҷавоби сусттар метавонист рақамҳои давраи кӯҳнаро зери сарлавҳаи
// давраи нав гузорад, ва ин хатои ХОМӮШ мебуд.
//
// `deps` танҳо `filters.key` аст — сатри устувори филтрҳо. Худи объекти `params`
// дар ҳар render нав аст ва ҳамчун вобастагӣ ҳалқаи беохир мезод.

import { useAuth } from "@buildhub/auth";
import type { CrmAnalyticsFilters } from "@buildhub/types";
import { useCrmQuery, type CrmQueryState } from "../shared/hooks";
import type { AnalyticsFiltersState } from "./useAnalyticsFilters";

/** Дархости ҳисобот аз `apiClient.crm.analytics`. */
export type AnalyticsLoader<T> = (
  api: ReturnType<typeof useAuth>["client"]["crm"]["analytics"],
  params: CrmAnalyticsFilters
) => Promise<T>;

export function usePanelData<T>(
  filters: AnalyticsFiltersState,
  load: AnalyticsLoader<T>,
  enabled = true
): CrmQueryState<T> {
  const { client } = useAuth();
  return useCrmQuery<T>(() => load(client.crm.analytics, filters.params), {
    enabled,
    deps: [filters.key],
    // Рақамҳо ҳангоми иваз кардани филтр набояд ба холӣ бипаранд ва баъд
    // баргарданд — ҷаҳиши ҷойгиршавӣ хондани саҳифаро душвор мекунад.
    keepPreviousData: true,
  });
}
