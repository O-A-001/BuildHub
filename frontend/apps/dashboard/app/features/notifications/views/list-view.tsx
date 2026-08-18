"use client";

// Саҳифаи РӮЙХАТи огоҳиномаҳо — `/notifications`.
//
// *** МАСЪАЛАИ МАРКАЗИИ ИН САҲИФА: ФИЛТРИ СЕРВЕР ВУҶУД НАДОРАД ***
//
// `NotificationViewSet` на `filterset_fields` дорад ва на `search_fields`, ва
// DRF параметри НОШИНОСи query-ро ХОМӮШОНА мепартояд. Се роҳ буд:
//
//   (а) филтрро нишон додан ва фиристодан — он ҳеҷ кор намекард ва корбар
//       фикр мекард, ки рӯйхат вайрон аст. Ин ҳамон ваъдаи дурӯғест, ки ин
//       мавҷ мебандад;
//   (б) филтрро тамоман нагузоштан — саҳифаи бе филтр дар ҷадвали садсатра
//       амалан бекора мешавад;
//   (в) роҳи интихобшуда: филтр ВОҚЕАН кор мекунад, вале дар саҳифаи ҶОРӢ, ва
//       баннери ошкор мегӯяд, ки рақами умумӣ ва саҳифабандӣ ба ҳамаи сатрҳо
//       тааллуқ доранд, на ба филтр.
//
// Қобилият ТАХМИН карда намешавад: `client.notifications.filterCapability()`
// сарҳадро бо қимати санҷишӣ месанҷад ва рӯзи васл шудани `filterset_fields`
// саҳифа худ ба худ ба филтри СЕРВЕРӢ мегузарад — ҳеҷ сатри ин файл иваз
// намешавад.
//
// *** «ҲАМАРО ХОНДАН» ҲАДДИ ОШКОР ДОРАД ***
// Сарҳади `read-all/` вуҷуд надорад (портал онро дорад, кабинети корманд — не),
// бинобар ин мизоҷ сатрҳои саҳифаи ҷориро якто-якто мехонад. Матни тугма ва
// паёми натиҷа ин ҳақиқатро пинҳон намекунанд.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import type { Notification, NotificationFilterCapability } from "@buildhub/types";
import { NOTIFICATION_STATUSES } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { REALTIME_NOTIFICATION_PREFIX, useRealtimeEvent } from "../../realtime";
import {
  NOTIFICATION_PERMISSIONS,
  NOTIFICATION_STATUS_TONES,
  NOTIFICATION_TARGET_KEYS,
  NotificationBadge,
  NotificationBanner,
  NotificationEmptyState,
  NotificationErrorState,
  NotificationField,
  NotificationPageHeader,
  NotificationPagination,
  NotificationTable,
  dateTimeText,
  monoStyle,
  notificationColors,
  notificationControlStyle,
  notificationRoutes,
  setUnreadCount,
  useNotificationError,
  useNotificationList,
  useNotificationMutation,
} from "../shared";

/**
 * Пешфарзи филтрҳо — дар сатҳи МОДУЛ, то `useNotificationList` онро дар ҳар
 * render ҳамчун объекти НАВ набинад ва рӯйхатро аз нав нахонад.
 */
const DEFAULT_FILTERS = { status: "", type: "" } as const;

type ListFilters = { status: string; type: string };

/**
 * Ҳадафи огоҳинома аз `data` — ФУНКСИЯИ СОФ (тест онро мустақим даъват мекунад).
 *
 * *** ЧАРО РОҲ ТАНҲО АЗ СЕРВЕР ГИРИФТА МЕШАВАД ***
 * Ҳамон қоидаи `DocumentIndexEntry.url`: мизоҷ ҳеҷ гоҳ роҳи домениро ХУДАШ
 * намесозад. `data` ҳоло танҳо ID-ҳо дорад (`document_id`, `task_id`…) ва сохтани
 * `/construction/documents/{id}` дар frontend нусхаи дуюми ҷадвали роҳҳо месохт,
 * ки рӯзи аввалин тағйири суроға ба истиноди шикаста табдил меёфт.
 *
 * Аз ин рӯ:
 *   * `data.url`-и сервер бошад -> ИСТИНОДи ҳақиқӣ;
 *   * танҳо ID бошад -> ID ҳамчун МАТНи мошинӣ нишон дода мешавад. Он ба
 *     корбар барои ҷустуҷӯ ва ба дастгирӣ барои таҳқиқ кӯмак мекунад ва ҳеҷ
 *     ваъдаи дурӯғи «клик кун» намедиҳад.
 *
 * ҚАРЗИ ОШКОР: то он даме, ки `apps/notifications/services.notify` майдони
 * `url`-ро (мисли `DocumentKind.url_template`) илова накунад, гузариши як-клика
 * ғайриимкон аст.
 */
export function notificationTarget(
  data: Record<string, unknown>
): { kind: "link"; href: string } | { kind: "id"; key: string; value: string } | null {
  const url = data.url;
  if (typeof url === "string" && url.startsWith("/")) return { kind: "link", href: url };
  for (const key of NOTIFICATION_TARGET_KEYS) {
    const value = data[key];
    if (typeof value === "string" && value !== "") return { kind: "id", key, value };
  }
  return null;
}

/**
 * Филтри МАҲАЛЛӢ рӯи сатрҳои саҳифаи ҷорӣ — ФУНКСИЯИ СОФ.
 *
 * Танҳо он гоҳ истифода мешавад, ки сарҳад филтрро НАДИДА мегирад. Муқоисаи
 * `type` бо `includes` аст, на бо баробарӣ: навъҳо иерархиянд
 * (`construction.document.review_requested`) ва корбар одатан префиксро
 * менависад.
 */
export function applyLocalFilter(
  rows: readonly Notification[],
  filters: ListFilters
): Notification[] {
  const type = filters.type.trim().toLocaleLowerCase();
  return rows.filter((row) => {
    if (filters.status !== "" && row.status !== filters.status) return false;
    if (type !== "" && !row.type.toLocaleLowerCase().includes(type)) return false;
    return true;
  });
}

export function NotificationListView() {
  const { client, hasPermission } = useAuth();
  const { locale, t } = useLocale();
  const errors = useNotificationError();

  const [capability, setCapability] = useState<NotificationFilterCapability>("unknown");
  const [readAllNote, setReadAllNote] = useState<string | null>(null);

  // Санҷиши қобилият ЯК бор дар як instance иҷро мешавад (кэш дар худи API).
  useEffect(() => {
    let cancelled = false;
    client.notifications.filterCapability().then(
      (value) => {
        if (!cancelled) setCapability(value);
      },
      () => {
        if (!cancelled) setCapability("unknown");
      }
    );
    return () => {
      cancelled = true;
    };
  }, [client]);

  const list = useNotificationList<Notification, ListFilters>({
    defaults: DEFAULT_FILTERS,
    fetch: (params) =>
      client.notifications.list({
        // Филтрҳо ҲАМЕША фиристода мешаванд: рӯзи васл шудани `filterset_fields`
        // саҳифа бе ҳеҷ тағйир ба филтри серверӣ мегузарад.
        status: params.status === "" ? undefined : params.status,
        type: params.type === "" ? undefined : params.type,
        page: params.page,
        page_size: params.page_size,
      }),
  });

  const refreshUnread = useCallback(async (): Promise<void> => {
    try {
      setUnreadCount(await client.notifications.unreadCount());
    } catch {
      setUnreadCount(null);
    }
  }, [client]);

  useEffect(() => {
    void refreshUnread();
  }, [refreshUnread]);

  // Рӯйдоди зинда — рӯйхат ва рақами зангӯла якҷоя нав мешаванд.
  useRealtimeEvent(REALTIME_NOTIFICATION_PREFIX, () => {
    list.reload();
    void refreshUnread();
  });

  const readOne = useNotificationMutation(async (id: string) => client.notifications.read(id), {
    onSuccess: () => {
      list.reload();
      void refreshUnread();
    },
  });

  const readAll = useNotificationMutation(
    async (ids: readonly string[]) => client.notifications.markAllRead(ids),
    {
      onSuccess: (result) => {
        setReadAllNote(
          result.skipped > 0
            ? t("notifications.list.readAllPartial")
            : t("notifications.list.readAllDone")
        );
        list.reload();
        void refreshUnread();
      },
    }
  );

  const serverFilters = capability === "supported";
  const rows = serverFilters ? list.items : applyLocalFilter(list.items, list.filters);
  const filtersActive = list.filters.status !== "" || list.filters.type !== "";
  const unreadOnPage = rows.filter((row) => row.status === "unread").map((row) => row.id);

  const busy = readOne.loading || readAll.loading;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <NotificationPageHeader
        title={t("notifications.list.title")}
        subtitle={t("notifications.list.subtitle")}
        actions={
          <>
            <Link href={notificationRoutes.settings} className="bhm-focusable">
              {t("notifications.nav.settings")}
            </Link>
            {/*
              *** ЭЪЛОН БА ХАРИДОРОН (Phase 16) ***
              Истинод ТАНҲО бо `message.send_bulk` пайдо мешавад — ҳамон коде,
              ки `views_bulk` талаб мекунад. Менюи болоии барнома банди партия
              надорад, бинобар ин ин ҷо ягона роҳи НАМОЁНИ вуруд аст: бе он
              саҳифа сохта мешуд ва ҳеҷ кас онро намедид — маҳз ҳамон «коди
              мурда», ки ин мавҷ мебандад.
            */}
            {hasPermission(NOTIFICATION_PERMISSIONS.sendBulk) ? (
              <Link href={notificationRoutes.announcement} className="bhm-focusable">
                {t("notifications.nav.announcement")}
              </Link>
            ) : null}
            <button
              type="button"
              className="bhm-focusable"
              disabled={busy || unreadOnPage.length === 0}
              onClick={() => {
                setReadAllNote(
                  unreadOnPage.length === 0 ? t("notifications.list.readAllEmpty") : null
                );
                void readAll.mutate(unreadOnPage);
              }}
            >
              {t("notifications.list.action.readAll")}
            </button>
          </>
        }
        meta={<span>{t("notifications.list.readAllHint")}</span>}
      />

      {/*
        Баннери ҲАҚИҚАТ. Он танҳо он гоҳ пайдо мешавад, ки корбар филтрро
        ВОҚЕАН гузошта бошад: дар саҳифаи бе филтр он садои беҳуда мебуд.
      */}
      {!serverFilters && filtersActive ? (
        <NotificationBanner
          tone="warning"
          role="status"
          testId="notifications-server-filter-missing"
          title={t("notifications.list.serverFilterMissing")}
          message={t("notifications.list.serverFilterMissingHint")}
        />
      ) : null}

      {readAllNote !== null ? (
        <p role="status" className="muted" style={{ margin: 0 }}>
          {readAllNote}
        </p>
      ) : null}

      <fieldset
        className="stack"
        style={{
          gap: 12,
          border: `1px solid ${notificationColors.border}`,
          borderRadius: 10,
          padding: 12,
        }}
      >
        <legend style={{ fontSize: 13, fontWeight: 600 }}>
          {serverFilters
            ? t("notifications.common.filters")
            : `${t("notifications.common.filters")} · ${t("notifications.list.localFilterNote")}`}
        </legend>

        <div className="row" style={{ gap: 12, flexWrap: "wrap", alignItems: "flex-start" }}>
          <NotificationField
            label={t("notifications.list.filter.status")}
            htmlFor="notifications-filter-status"
          >
            {({ describedBy }) => (
              <select
                id="notifications-filter-status"
                aria-describedby={describedBy}
                style={notificationControlStyle(false)}
                value={list.filters.status}
                onChange={(event) => list.setFilters({ status: event.target.value })}
              >
                <option value="">{t("notifications.list.filter.all")}</option>
                {NOTIFICATION_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {t(`notifications.list.status.${status}`)}
                  </option>
                ))}
              </select>
            )}
          </NotificationField>

          <NotificationField
            label={t("notifications.list.filter.type")}
            htmlFor="notifications-filter-type"
            hint={t("notifications.list.filter.typePlaceholder")}
          >
            {({ describedBy }) => (
              <input
                id="notifications-filter-type"
                type="text"
                aria-describedby={describedBy}
                style={notificationControlStyle(false)}
                value={list.filters.type}
                onChange={(event) => list.setFilters({ type: event.target.value })}
              />
            )}
          </NotificationField>

          <button
            type="button"
            className="bhm-focusable"
            disabled={!filtersActive}
            onClick={() => list.clearFilters()}
            style={{ alignSelf: "flex-end" }}
          >
            {t("notifications.common.clearFilters")}
          </button>
        </div>
      </fieldset>

      {list.error !== null && list.error !== undefined ? (
        <NotificationErrorState
          variant={
            errors.isForbidden(list.error)
              ? "forbidden"
              : errors.isRateLimited(list.error)
                ? "rateLimited"
                : "error"
          }
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error) || null}
          onRetry={() => list.reload()}
        />
      ) : rows.length === 0 && !list.loading ? (
        <NotificationEmptyState variant={filtersActive ? "noResults" : "empty"} />
      ) : (
        <>
          <NotificationTable
            caption={t("notifications.list.caption")}
            rows={rows}
            rowKey={(row) => row.id}
            loading={list.loading}
            columns={[
              {
                key: "title",
                header: t("notifications.list.column.title"),
                render: (row) => {
                  const target = notificationTarget(row.data);
                  return (
                    <span className="stack" style={{ gap: 2 }}>
                      <strong style={{ fontSize: 14 }}>{row.title}</strong>
                      {row.body === "" ? null : (
                        <span className="muted" style={{ fontSize: 13 }}>
                          {row.body}
                        </span>
                      )}
                      {target === null ? null : target.kind === "link" ? (
                        <Link href={target.href} className="bhm-focusable" style={{ fontSize: 12 }}>
                          {t("notifications.list.action.open")}
                        </Link>
                      ) : (
                        <span
                          style={{ ...monoStyle, color: notificationColors.textMuted }}
                          title={t("notifications.list.targetHint")}
                        >
                          {`${target.key}: ${target.value}`}
                        </span>
                      )}
                    </span>
                  );
                },
              },
              {
                key: "type",
                header: t("notifications.list.column.type"),
                hideOnMobile: true,
                render: (row) => <span style={monoStyle}>{row.type}</span>,
              },
              {
                key: "status",
                header: t("notifications.list.column.status"),
                render: (row) => (
                  <NotificationBadge
                    code={row.status}
                    namespace="notifications.list.status"
                    toneMap={NOTIFICATION_STATUS_TONES}
                  />
                ),
              },
              {
                key: "created",
                header: t("notifications.list.column.created"),
                hideOnMobile: true,
                render: (row) => dateTimeText(locale, row.created_at),
              },
              {
                key: "actions",
                header: t("notifications.list.column.actions"),
                render: (row) =>
                  row.status === "unread" ? (
                    <button
                      type="button"
                      className="bhm-focusable"
                      disabled={busy}
                      onClick={() => {
                        void readOne.mutate(row.id);
                      }}
                    >
                      {t("notifications.list.action.read")}
                    </button>
                  ) : (
                    <span className="muted" style={{ fontSize: 12 }}>
                      {dateTimeText(locale, row.read_at)}
                    </span>
                  ),
              },
            ]}
          />

          <NotificationPagination
            page={list.page}
            pageCount={list.pageCount}
            count={list.count}
            pageSize={list.pageSize}
            onPage={(page) => list.setPage(page)}
            disabled={list.loading}
          />
        </>
      )}
    </div>
  );
}
