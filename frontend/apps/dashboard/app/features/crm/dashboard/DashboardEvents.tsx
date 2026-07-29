"use client";

// Widget-и «Рӯйдодҳои охирин» — `GET /crm/timeline/`.
//
// *** ИҶОЗАТ ИН ҶО ДИГАР АСТ ***
// Лента иҷозати `crm_contact.view` Ё `crm_lead.view`-ро мехоҳад
// (`timeline.VIEW_PERMISSIONS`), на иҷозати таҳлилро. Барои ҳамин widget гейти
// ҶУДОГОНА дорад: агенти фурӯше, ки таҳлил надорад, ба ҳар ҳол лентаи худро
// мебинад, ва баръакс.
//
// *** ИСТИНОД БА ОБЪЕКТИ РӮЙДОД ***
// Ҳар сатр ба саҳифаи объекти худ мебарад — вагарна мизи корӣ рӯйхати «танҳо
// хондан» мемонд ва агент барои кушодани lead аз меню аз нав ҷустуҷӯ мекард.
// Роҳҳо аз `crmSubjectHref`-и реестри навигатсия меоянд, на аз сатри дастӣ:
// ҳамон функсия дар ҳамаи чор лентаи CRM истифода мешавад ва навъе, ки саҳифа
// надорад (`note`, `unit_interest`), `null` мегирад.
//
// *** «БЕШТАР» БЕ ҶАМЪКУНИИ ДАСТӢ ***
// Ба ҷои нигоҳ доштани рӯйхати ҷамъшуда дар state, ҳаҷми САҲИФА зиёд мешавад ва
// дархост такрор меёбад. Ҳамин тавр ҳимояи ҷавоби кӯҳнаи `useCrmQuery` дар ҷои
// худ мемонад ва рӯйдоди нав ҳангоми «бештар» дукарата пайдо намешавад — камбудии
// маъмули ҷамъкунии дастӣ.

import { useCallback, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, TimelineEvent } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { CrmTimeline, useCrmQuery, useCrmRealtimeEvent } from "../shared";
import { crmSubjectHref } from "../navigation";
import { AnalyticsPanel } from "../analytics/PanelState";
import { dayEndIso, dayStartIso } from "../analytics/filters";
import type { AnalyticsFiltersState } from "../analytics/useAnalyticsFilters";

/** Шумораи рӯйдодҳо дар қадами аввал ва дар ҳар пахши «бештар». */
const PAGE_STEP = 10;
/** Ҳадди боло — лента ҷои widget аст, на саҳифаи мустақил. */
const MAX_EVENTS = 50;

export function DashboardEvents({ filters }: { filters: AnalyticsFiltersState }) {
  const { client } = useAuth();
  const { t } = useLocale();
  const [pageSize, setPageSize] = useState(PAGE_STEP);

  // Аз ҳашт филтри таҳлил ба лента танҳо ДУ мувофиқат мекунанд: сана. Лоиҳа,
  // бино ва даста дар `TimelineQuerySerializer` вуҷуд надоранд, ва фиристодани
  // онҳо 400 медод. `assigned_to` низ мувофиқ нест: он МАСЪУЛ аст, ва `actor`-и
  // лента — иҷрокунандаи рӯйдод; ин ду мафҳуми гуногунанд.
  const dateFrom = dayStartIso(filters.filters.date_from);
  const dateTo = dayEndIso(filters.filters.date_to);
  const rangeKey = `${dateFrom ?? ""}|${dateTo ?? ""}|${pageSize}`;

  const query = useCrmQuery<Paginated<TimelineEvent>>(
    () =>
      client.crm.analytics.timeline({
        page: 1,
        page_size: pageSize,
        ...(dateFrom === null ? {} : { date_from: dateFrom }),
        ...(dateTo === null ? {} : { date_to: dateTo }),
      }),
    { deps: [rangeKey], keepPreviousData: true }
  );

  // *** ЧАРО ЛЕНТА БА REALTIME ОБУНА МЕШАВАД ***
  // Мизи корӣ ягона экранест, ки агент онро КУШОДА мемонад: он «ҳозир чӣ шуд»-ро
  // нишон медиҳад. Бе обуна он ба суратгирии лаҳзаи кушодан табдил меёфт —
  // ҳамкор контактро месохт ё deal-ро мебурд, вале мизи корӣ то навсозии ДАСТӢ
  // ҳамон рӯйхати кӯҳнаро нигоҳ медошт. Ғайр аз ин, қабати CRM socket-ро танҳо
  // он гоҳ мекушояд, ки ҳадди аққал як компонент онро талаб кунад
  // (`users === 0` -> пайваст кушода намешавад), яъне дар мизи корӣ канали
  // realtime умуман бедор намешуд.
  //
  // Префикси холӣ — ҲАМАИ рӯйдодҳо: маҳз ҳамин лента ҳамаи доменҳоро ҷамъ
  // мекунад ва ҳар филтри махсус як домени навро хомӯшона аз он берун мемонд.
  useCrmRealtimeEvent("", query.reload);

  const events = query.data?.results ?? [];
  const count = query.data?.count ?? 0;
  const hasMore = events.length < Math.min(count, MAX_EVENTS);

  const loadMore = useCallback(() => {
    setPageSize((size) => Math.min(size + PAGE_STEP, MAX_EVENTS));
  }, []);

  return (
    <AnalyticsPanel
      title={t("crm.dashboard.events.title")}
      description={t("crm.dashboard.events.hint")}
      loading={query.loading && events.length === 0}
      error={query.error}
      onRetry={query.reload}
    >
      <CrmTimeline
        events={events}
        loading={false}
        hasMore={hasMore}
        onLoadMore={loadMore}
        loadingMore={query.loading}
        emptyTitle={t("crm.dashboard.events.emptyTitle")}
        emptyHint={t("crm.dashboard.events.emptyHint")}
        subjectHref={crmSubjectHref}
      />
    </AnalyticsPanel>
  );
}

export default DashboardEvents;
