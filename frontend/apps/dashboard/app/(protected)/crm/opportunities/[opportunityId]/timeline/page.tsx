"use client";

// Лентаи пурраи рӯйдодҳои deal —
// `/crm/opportunities/[opportunityId]/timeline`.
//
// Манбаъ `GET /crm/timeline/?opportunity=<id>` аст — лентаи ЯГОНАИ CRM. Он
// рӯйдодҳои ҲАМАИ объектҳои марбутро дар ЯК дархост меорад: марҳилаи deal,
// таваҷҷуҳ ба объект, фаъолият, ёддошт, намоиш ва банд. Маҳз барои ҳамин ин ҷо
// панҷ дархост ба панҷ домени ҳамсоя нест.
//
// САҲИФАБАНДӢ «боз бор кардан» аст, на рақами саҳифа: лента вақтист ва рақами
// саҳифа дар он маъно надорад — байни ду дархост рӯйдоди нав пайдо мешавад ва
// сарҳади саҳифаҳо мелағжад. Бинобар ин рӯйдодҳо ҷамъ мешаванд ва тугмаи
// «Рӯйдодҳои қаблӣ» саҳифаи навбатиро илова мекунад.

import { useCallback, useState } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type { TimelineEvent } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  CrmPageHeader,
  CrmPermissionGuard,
  CrmTimeline,
  useCrmError,
  useCrmQuery,
} from "../../../../../features/crm/shared";
import {
  OPPORTUNITY_PERMISSIONS,
  opportunityHref,
} from "../../../../../features/crm/opportunities";
// Истинод ба объекти рӯйдод — ЯГОНА функсия барои ҳамаи лентаҳои CRM; ниг.
// шарҳи `crmSubjectHref` дар реестри навигатсия.
import { crmSubjectHref } from "../../../../../features/crm/navigation";

const PAGE_SIZE = 25;

function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

export default function OpportunityTimelinePage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const params = useParams();
  const crmError = useCrmError();

  const opportunityId = routeParam(params.opportunityId);
  const [page, setPage] = useState(1);

  const query = useCrmQuery<{ events: TimelineEvent[]; hasMore: boolean }>(
    async () => {
      // Ҳар боркунӣ ҲАМАИ саҳифаҳои то ҳозир хондашударо аз нав мегирад.
      // Ин қасдан аст: `useCrmQuery` як ҷавоб дорад, ва ҷамъкунии дастӣ дар
      // `setData` ҳимояи «ҷавоби кӯҳна»-ро вайрон мекард. Шумораи саҳифаҳо дар
      // амал хеле кам аст.
      const pages = await Promise.all(
        Array.from({ length: page }, (_unused, index) =>
          client.crm.opportunities.timeline(opportunityId, {
            page: index + 1,
            page_size: PAGE_SIZE,
          })
        )
      );
      const events = pages.flatMap((chunk) => chunk.results);
      const last = pages[pages.length - 1];
      return { events, hasMore: last !== undefined && last.next !== null };
    },
    { enabled: opportunityId !== "", deps: [opportunityId, page], keepPreviousData: true }
  );

  const loadMore = useCallback(() => setPage((current) => current + 1), []);

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={t("crm.opportunities.timelineTitle")}
          subtitle={t("crm.opportunities.timelineSubtitle")}
          backHref={opportunityHref(opportunityId)}
          backLabel={t("crm.opportunities.backToDeal")}
        />

        <CrmTimeline
          events={query.data?.events ?? []}
          loading={query.loading && query.data === null}
          loadingMore={query.loading && query.data !== null}
          error={query.error === null ? null : crmError.message(query.error)}
          onRetry={query.reload}
          hasMore={query.data?.hasMore ?? false}
          onLoadMore={loadMore}
          emptyTitle={t("crm.opportunities.timelineEmpty")}
          emptyHint={t("crm.opportunities.timelineEmptyHint")}
          subjectHref={crmSubjectHref}
        />
      </div>
    </CrmPermissionGuard>
  );
}
