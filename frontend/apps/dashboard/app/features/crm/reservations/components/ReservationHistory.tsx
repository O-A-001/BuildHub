"use client";

// Таърихи append-only-и гузаришҳои ҳолати банд.
//
// Ин ҷадвал ҳеҷ гоҳ таҳрир намешавад, бинобар ин он далели аудит аст: ҳар
// сатр мегӯяд, ки ҳолат аз чӣ ба чӣ гузашт, бо кадом сабаб, аз кадом манбаъ
// (дасти корбар, автоматизатсия, система) ва бо кадом версия.
//
// ЭЗОҲ ДАР БОРАИ ИҶРОКУНАНДА: serializer танҳо `changed_by` (UUID) медиҳад ва
// НОМИ корбарро не. Нишон додани UUID ба корбар маънои надорад, бинобар ин ба
// ҷои он `actor_role` (кодҳои нақш) нишон дода мешавад, агар он пур бошад.
// Ин маҳдудияти қарордоди backend аст, на интихоби тарҳ.

import { useCallback, useState } from "react";
import type { CSSProperties } from "react";
import { useAuth } from "@buildhub/auth";
import type { Paginated, ReservationStatusHistoryEntry } from "@buildhub/types";
import { RESERVATION_STATUS_ENUM } from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmActivityFeed,
  CrmPagination,
  type CrmActivityFeedItem,
  type CrmActivityFeedMeta,
} from "../../shared/components";
import { useCrmError } from "../../shared/errors";
import { useCrmDictionaries, useCrmQuery } from "../../shared/hooks";

/** Саҳифаи хурд: таърих блоки ёрирасон аст, на мазмуни асосии саҳифа. */
const PAGE_SIZE = 10;

export interface ReservationHistoryProps {
  reservationId: string;
  /**
   * Ҳар тағйири ин рақам хонишро такрор мекунад.
   *
   * Пас аз ҳар амали муваффақ таърих як сатри нав мегирад — бе ин сигнал
   * корбар натиҷаи амали худро дар рӯйхат намедид.
   */
  refreshToken: number;
  style?: CSSProperties;
}

export function ReservationHistory({ reservationId, refreshToken, style }: ReservationHistoryProps) {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const { label } = useCrmDictionaries();

  const [page, setPage] = useState(1);

  const query = useCrmQuery<Paginated<ReservationStatusHistoryEntry>>(
    () => client.crm.reservations.history(reservationId, { page, page_size: PAGE_SIZE }),
    { deps: [reservationId, page, refreshToken], keepPreviousData: true }
  );

  const reload = query.reload;
  const retry = useCallback(() => reload(), [reload]);

  const rows = query.data?.results ?? [];
  const count = query.data?.count ?? 0;

  const items: CrmActivityFeedItem[] = rows.map((row) => {
    const meta: CrmActivityFeedMeta[] = [];

    if (row.from_status !== "") {
      meta.push({
        key: "from",
        label: t("crm.common.status"),
        value: `${label(RESERVATION_STATUS_ENUM, row.from_status)} → ${label(
          RESERVATION_STATUS_ENUM,
          row.to_status
        )}`,
      });
    }

    meta.push({
      key: "source",
      label: t("crm.common.details"),
      value: label("CRMHistorySource", row.source),
    });

    if (row.actor_role !== "") {
      meta.push({ key: "role", label: t("crm.common.owner"), value: row.actor_role });
    }

    if (row.version_before !== null && row.version_after !== null) {
      meta.push({
        key: "version",
        label: t("crm.reservations.field.rowVersion"),
        value: `${row.version_before} → ${row.version_after}`,
      });
    }

    return {
      id: row.id,
      title: label(RESERVATION_STATUS_ENUM, row.to_status),
      statusCode: row.to_status,
      statusLabel: label(RESERVATION_STATUS_ENUM, row.to_status),
      occurredAt: row.created_at,
      body: row.reason === "" ? null : row.reason,
      meta,
    };
  });

  return (
    <div className="stack" style={{ gap: 12, ...style }}>
      <CrmActivityFeed
        items={items}
        loading={query.loading}
        error={query.error === null ? null : message(query.error)}
        onRetry={retry}
        ariaLabel={t("crm.reservations.section.history")}
        emptyTitle={t("crm.reservations.section.history")}
        emptyHint={t("crm.reservations.note.historyEmpty")}
      />
      <CrmPagination
        hideOnSinglePage
        page={page}
        pageSize={PAGE_SIZE}
        count={count}
        disabled={query.loading}
        onPageChange={setPage}
      />
    </div>
  );
}

export default ReservationHistory;
