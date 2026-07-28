"use client";

// Хронологияи lead — `GET /crm/timeline/?lead=<id>`.
//
// Ҳамон қоидаи саҳифаи контакт: саҳифабандии серверӣ, ҷамъшавии сатрҳо ва
// истинод танҳо ба он навъҳое, ки маршрути ВОҚЕӢ доранд.

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import type { Paginated, TimelineEvent } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  CrmTimeline,
  CrmTimelineFilters,
  useCrmError,
} from "../../../../../features/crm/shared";
import { crmSubjectHref } from "../../../../../features/crm/navigation";
import { useLead, useLeadTimeline } from "../../../../../features/crm/leads/hooks";
import { LeadShell } from "../LeadShell";

const PAGE_SIZE = 25;

export default function CrmLeadTimelinePage() {
  const params = useParams();
  const { t } = useLocale();
  const errors = useCrmError();

  const rawId = params.leadId;
  const leadId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");

  const leadQuery = useLead(leadId);
  const [page, setPage] = useState(1);
  const [eventType, setEventType] = useState("");
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const timeline = useLeadTimeline(leadId, page, PAGE_SIZE, eventType);

  // Ҳар ҶАВОБ як бор ҷамъ карда мешавад — муқоиса аз рӯи ИДЕНТИТЕТИ объект.
  //
  // ЧАРО НЕ ТАНҲО `page`: пас аз пахши «Рӯйдодҳои қаблӣ» як render ҳаст, ки дар
  // он `page` аллакай 2, вале `data` ҳанӯз ҷавоби саҳифаи 1 аст
  // (`keepPreviousData`). Такя ба `page` дар ҳамон лаҳза сатрҳои саҳифаи 1-ро
  // ДУ БОР илова мекард. Идентитети объект ин ҳолатро комилан бартараф мекунад:
  // ҷавоби кӯҳна ҳамон объекти аллакай ҷамъшуда аст.
  const received = timeline.data;
  const mergedRef = useRef<Paginated<TimelineEvent> | null>(null);
  useEffect(() => {
    if (received === null || received === mergedRef.current) return;
    mergedRef.current = received;
    setEvents((previous) => (page === 1 ? received.results : [...previous, ...received.results]));
  }, [page, received]);

  // Ҳар тағйири филтр рӯйхати ҶАМЪШУДАРО аз нав сар мекунад: вагарна сатрҳои
  // филтри пештара дар лента мемонданд ва натиҷа омехта мешуд.
  useEffect(() => {
    setPage(1);
    setEvents([]);
  }, [leadId, eventType]);

  const hasMore = received !== null && received.next !== null;

  return (
    <LeadShell
      leadId={leadId}
      lead={leadQuery.data}
      loading={leadQuery.loading}
      error={leadQuery.error}
      onRetry={leadQuery.reload}
      active="timeline"
    >
      <CrmTimelineFilters
        eventType={eventType}
        onEventTypeChange={setEventType}
        disabled={timeline.loading && events.length === 0}
      />

      <CrmTimeline
        events={events}
        loading={timeline.loading && events.length === 0}
        loadingMore={timeline.loading && events.length > 0}
        error={timeline.error === null ? null : errors.message(timeline.error)}
        onRetry={timeline.reload}
        hasMore={hasMore}
        onLoadMore={() => setPage((previous) => previous + 1)}
        emptyTitle={t("crm.leads.timeline.empty")}
        emptyHint={t("crm.leads.timeline.emptyHint")}
        subjectHref={crmSubjectHref}
      />
    </LeadShell>
  );
}
