"use client";

// Хронологияи контакт — `GET /crm/timeline/?contact=<id>`.
//
// Лента саҳифабандии СЕРВЕРӢ дорад ва «Рӯйдодҳои қаблӣ» саҳифаи навбатиро
// илова мекунад, на аз нав бор мекунад: `CrmTimeline` рӯйхати ҷамъшударо
// мегирад, бинобар ин ҷамъшавӣ ин ҷо иҷро мешавад.
//
// Истиноди объекти рӯйдод аз рӯи `subject.type` сохта мешавад. Танҳо он навъҳое
// истинод мегиранд, ки маршрути онҳо ВОҚЕАН вуҷуд дорад — вагарна корбар ба
// саҳифаи 404 меафтод.

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import type { Paginated, TimelineEvent, TimelineSubject } from "@buildhub/types";
import { useLocale } from "../../../../../locale";
import {
  CrmTimeline,
  CrmTimelineFilters,
  useCrmError,
} from "../../../../../features/crm/shared";
import { contactRoutes } from "../../../../../features/crm/contacts/constants";
import { useContact, useContactTimeline } from "../../../../../features/crm/contacts/hooks";
import { leadRoutes } from "../../../../../features/crm/leads/constants";
import { ContactShell } from "../ContactShell";

const PAGE_SIZE = 25;

/**
 * Истинод ба объекти рӯйдод.
 *
 * `null` = бе истинод. Навъҳое, ки саҳифаи худро дар Phase 3 надоранд (ёддошт,
 * таваҷҷуҳ ба объект), қасдан бе истинод мемонанд.
 */
function subjectHref(subject: TimelineSubject): string | null {
  switch (subject.type) {
    case "contact":
      return contactRoutes.detail(subject.id);
    case "lead":
      return leadRoutes.detail(subject.id);
    case "opportunity":
      return `/crm/opportunities/${subject.id}`;
    case "activity":
      return `/crm/activities/${subject.id}`;
    case "showing":
      return `/crm/showings/${subject.id}`;
    case "reservation":
      return `/crm/reservations/${subject.id}`;
    case "note":
    case "unit_interest":
      return null;
  }
}

export default function CrmContactTimelinePage() {
  const params = useParams();
  const { t } = useLocale();
  const errors = useCrmError();

  const rawId = params.contactId;
  const contactId = typeof rawId === "string" ? rawId : (rawId?.[0] ?? "");

  const contactQuery = useContact(contactId);
  const [page, setPage] = useState(1);
  const [eventType, setEventType] = useState("");
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const timeline = useContactTimeline(contactId, page, PAGE_SIZE, eventType);

  // Саҳифаи нав ба рӯйхати ҷамъшуда илова мешавад; саҳифаи аввал онро аз нав
  // мегузорад (масалан баъди иваз шудани контакт).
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
  }, [contactId, eventType]);

  const hasMore = received !== null && received.next !== null;

  return (
    <ContactShell
      contactId={contactId}
      contact={contactQuery.data}
      loading={contactQuery.loading}
      error={contactQuery.error}
      onRetry={contactQuery.reload}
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
        emptyTitle={t("crm.contacts.timeline.empty")}
        emptyHint={t("crm.contacts.timeline.emptyHint")}
        subjectHref={subjectHref}
      />
    </ContactShell>
  );
}
