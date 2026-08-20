"use client";

// Экрани «Огоҳиномаҳо» — `/field/notifications`.
//
// =============================================================================
// *** СЕ ҲАҚИҚАТИ САРҲАД, КИ ИН ЭКРАН ПИНҲОН НАМЕКУНАД ***
// =============================================================================
//
// 【1. `/notifications/unread-count/` ВУҶУД НАДОРАД】
// Он танҳо дар портали муштарӣ ҳаст (`/portal/notifications/unread-count/`).
// Дар домени КОРМАНДӢ `client.notifications.unreadCount()` рақамро аз
// `list({status:"unread"}).count` мегирад ва агар филтри сервер набошад,
// `null` бармегардонад. Аз ин рӯ ин экран рақами «0»-и сохта НАМЕНАВИСАД:
// набудани рақам ошкоро гуфта мешавад. «0» дар ҷои «намедонам» бадтарин
// вариант аст — прораб мебинад, ки ҳама чиз хонда шудааст, ва экранро
// намекушояд.
//
// 【2. `/notifications/read-all/` низ ВУҶУД НАДОРАД】
// `client.notifications.markAllRead(ids)` ҳалқаи МИЗОҶӢ аст: он ҳамон
// `POST {id}/read/`-ро барои ҳар ID мефиристад ва `{marked, skipped}`
// бармегардонад. Аз ин рӯ тугма «ҳамаро» намегӯяд, балки «сатрҳои ҳамин
// саҳифаро» — ва агар як сатр наравад, `skipped` ошкоро нишон дода мешавад.
// «Ба навбат гузошта шуд» ≠ «фиристода шуд».
//
// 【3. ФИЛТРИ СЕРВЕР ТАХМИН КАРДА НАМЕШАВАД】
// `NotificationViewSet` `filterset_fields` надорад ва DRF параметри ношиносро
// ХОМӮШОНА мепартояд. `filterCapability()` сарҳадро бо қимати санҷишӣ месанҷад.
// То он ҷавоб надиҳад, интихоби «Хонданашуда» УМУМАН render НАМЕШАВАД: филтре,
// ки рӯйхатро тағйир намедиҳад, корбарро бовар мекунонд, ки хабарҳо гум
// шудаанд.
//
// =============================================================================
// *** ЧАРО ИСТИНОД БА ОБЪЕКТ НЕСТ ***
// =============================================================================
// `Notification.data` як JSON-и озод аст ва роҳи саҳифаро НАМЕДИҲАД. Сохтани
// роҳ дар мизоҷ (`/field/tasks/${data.task_id}`) ҳамон хатоест, ки қоидаи
// Phase 13 манъ мекунад: рӯзи иваз шудани роҳ ё номи калид корбар ба саҳифаи
// 404 мерасид. Аз ин рӯ экран маълумоти `data`-ро ҳамчун МАТН нишон медиҳад ва
// ошкоро мегӯяд, ки гузариш нест.

import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import { notificationEventTitle } from "@buildhub/i18n";
import type {
  Notification,
  NotificationFilterCapability,
  Paginated,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  useFieldSharedStyles,
} from "../shared";
import { fieldDate, fieldTime, useFieldAction, useFieldError, useFieldLoad } from "./_data";

/** Ҳамон коди зангӯлаи dashboard. */
export const NOTIFICATIONS_VIEW_PERMISSION = "notification.view";

/** Чанд сатр дар як саҳифа. Дар экрани 360px аз ин зиёд амалан хонда намешавад. */
const PAGE_SIZE = 20;

/**
 * Заминаи `data` дар шакли ҷуфтҳои ХОНДАШАВАНДА — функсияи СОФ.
 *
 * Танҳо қиматҳои скалярӣ гирифта мешаванд: объект ва массив дар корти телефон
 * ҳамчун `[object Object]` меафтоданд. Ҳадди се ҷуфт — корт набояд аз хабар
 * дарозтар шавад.
 */
export function notificationContext(
  data: Readonly<Record<string, unknown>>,
  limit = 3
): readonly (readonly [string, string])[] {
  const pairs: (readonly [string, string])[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (pairs.length >= limit) break;
    if (typeof value === "string" && value !== "") pairs.push([key, value]);
    else if (typeof value === "number") pairs.push([key, String(value)]);
  }
  return pairs;
}

export function FieldNotificationsView() {
  const { t } = useLocale();
  const { client } = useAuth();
  const errors = useFieldError();
  useFieldSharedStyles();

  const [unreadOnly, setUnreadOnly] = useState(false);
  const [marked, setMarked] = useState<{ marked: number; skipped: number } | null>(null);

  // Қобилияти филтр ЯК маротиба санҷида мешавад ва дар худи мизоҷ кэш мешавад.
  const capability = useFieldLoad<NotificationFilterCapability>(
    () => client.notifications.filterCapability(),
    { deps: [] }
  );
  const filterWorks = capability.data === "supported";

  const list = useFieldLoad<Paginated<Notification>>(
    () =>
      client.notifications.list({
        ...(filterWorks && unreadOnly ? { status: "unread" } : {}),
        page: 1,
        page_size: PAGE_SIZE,
      }),
    { enabled: !capability.loading, deps: [filterWorks, unreadOnly] }
  );

  const unread = useFieldLoad<number | null>(() => client.notifications.unreadCount(), {
    enabled: !capability.loading,
    deps: [filterWorks],
  });

  const readOne = useFieldAction(async (id: string) => client.notifications.read(id));
  const readPage = useFieldAction(async (ids: readonly string[]) =>
    client.notifications.markAllRead(ids)
  );

  const unreadIds = useMemo(
    () => (list.data?.results ?? []).filter((row) => !row.is_read).map((row) => row.id),
    [list.data]
  );

  const refresh = useCallback(() => {
    list.reload();
    unread.reload();
  }, [list, unread]);

  const onRead = useCallback(
    async (id: string) => {
      const outcome = await readOne.run(id);
      if (outcome.status === "done") refresh();
    },
    [readOne, refresh]
  );

  const onReadPage = useCallback(async () => {
    const outcome = await readPage.run(unreadIds);
    if (outcome.status === "done") {
      setMarked(outcome.data);
      refresh();
    }
  }, [readPage, refresh, unreadIds]);

  const actionError = readOne.error ?? readPage.error;
  const rows = list.data?.results ?? [];

  return (
    <>
      <FieldPageHeader title={t("field.notifications.title")} />

      {/* --- ҳисоби хонданашудаҳо --- */}
      <div style={{ ...fieldCardStyle, marginTop: 12, display: "grid", gap: 4 }}>
        {/*
          `capability.loading` ҳатман дар ҳамин шарт аст. Бе он экран дар
          лаҳзаи аввал (`enabled: false` -> `data: null`) матни «сервер рақам
          намедиҳад»-ро НИШОН МЕДОД ва баъд онро иваз мекард — яъне ба корбар
          хабари нодуруст мерасид ва тест ҳамон лаҳзаро гирифт.
        */}
        {unread.loading || capability.loading ? (
          <FieldLoadingState rows={1} />
        ) : unread.data === null || unread.data === undefined ? (
          <>
            <strong style={{ fontSize: 14 }}>{t("field.notifications.countUnknown")}</strong>
            <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
              {t("field.notifications.countUnknownHint")}
            </span>
          </>
        ) : (
          <div
            data-testid="field-notifications-unread-count"
            style={{ display: "flex", alignItems: "center", gap: 8 }}
          >
            <FieldBadge
              tone={unread.data > 0 ? "info" : "neutral"}
              label={t("field.notifications.unread")}
            />
            <strong style={{ fontSize: 18 }}>{unread.data}</strong>
          </div>
        )}
      </div>

      {/* --- филтр (танҳо агар сервер онро ВОҚЕАН дастгирӣ кунад) --- */}
      {filterWorks ? (
        <div
          role="group"
          aria-label={t("field.notifications.title")}
          data-testid="field-notifications-filter"
          style={{ display: "flex", gap: 8, marginTop: 12 }}
        >
          <button
            type="button"
            className={unreadOnly ? "bhfl-btn" : "bhfl-btn bhfl-btn-primary"}
            aria-pressed={!unreadOnly}
            onClick={() => setUnreadOnly(false)}
          >
            {t("field.notifications.all")}
          </button>
          <button
            type="button"
            className={unreadOnly ? "bhfl-btn bhfl-btn-primary" : "bhfl-btn"}
            aria-pressed={unreadOnly}
            onClick={() => setUnreadOnly(true)}
          >
            {t("field.notifications.unread")}
          </button>
        </div>
      ) : capability.loading ? null : (
        <div
          data-testid="field-notifications-no-filter"
          style={{ ...fieldCardStyle, marginTop: 12, display: "grid", gap: 4 }}
        >
          <strong style={{ fontSize: 14 }}>{t("field.notifications.filterMissing")}</strong>
          <span style={{ fontSize: 13, color: fieldColors.textMuted }}>
            {t("field.notifications.filterMissingHint")}
          </span>
        </div>
      )}

      {actionError ? (
        <FieldErrorState
          message={errors.message(actionError)}
          requestId={errors.requestId(actionError) || null}
          requiredPermission={errors.requiredPermission(actionError) || null}
          style={{ padding: "16px 4px" }}
        />
      ) : null}

      {marked !== null ? (
        <p role="status" style={{ margin: "12px 0 0", fontSize: 14 }}>
          {t("field.notifications.marked")}: {marked.marked}
          {marked.skipped > 0 ? ` · ${t("field.notifications.skipped")}` : ""}
        </p>
      ) : null}

      {/*
        Тугма ТАНҲО ҳангоми мавҷуд будани сатри хонданашуда. Бе он ҳар пахш як
        ҳалқаи холии дархостҳо мешуд ва корбар «кор накард»-ро мебинад.
      */}
      {unreadIds.length > 0 ? (
        <button
          type="button"
          className="bhfl-btn"
          data-testid="field-notifications-mark-page"
          style={{ marginTop: 12 }}
          disabled={readPage.loading}
          onClick={onReadPage}
        >
          {t("field.notifications.markPage")}
        </button>
      ) : null}

      {list.loading ? <FieldLoadingState /> : null}
      {list.error ? (
        <FieldErrorState
          message={errors.message(list.error)}
          requestId={errors.requestId(list.error) || null}
          onRetry={refresh}
        />
      ) : null}
      {!list.loading && !list.error && rows.length === 0 ? (
        <FieldEmptyState
          title={t("field.notifications.empty")}
          hint={t("field.notifications.emptyHint")}
        />
      ) : null}

      <ul style={listStyle} data-testid="field-notifications-list">
        {rows.map((row) => (
          <NotificationRow
            key={row.id}
            row={row}
            busy={readOne.loading}
            onRead={onRead}
          />
        ))}
      </ul>
    </>
  );
}

// =============================================================================
// Ҷузъҳои дохилӣ
// =============================================================================

const listStyle = { listStyle: "none", margin: "16px 0 0", padding: 0, display: "grid", gap: 12 };

interface NotificationRowProps {
  row: Notification;
  busy: boolean;
  onRead: (id: string) => void;
}

function NotificationRow({ row, busy, onRead }: NotificationRowProps): ReactNode {
  const { locale, t } = useLocale();
  const context = notificationContext(row.data);

  return (
    <li style={{ ...fieldCardStyle, display: "grid", gap: 6 }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        {/* Сарлавҳа аз рӯи КОДи рӯйдод — backend онро ба ЯК забон дар база
            «мепазад»; ниг. `packages/i18n/src/notifications/events.ts`. */}
        <strong style={{ fontSize: 15 }}>
          {notificationEventTitle(locale, row.type, row.title)}
        </strong>
        {row.is_read ? null : (
          <FieldBadge tone="info" label={t("field.notifications.unread")} />
        )}
      </div>

      {row.body ? (
        <p className="bhfl-clamp-2" style={{ margin: 0, fontSize: 14 }}>
          {row.body}
        </p>
      ) : null}

      <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
        {fieldDate(row.created_at)} · {fieldTime(row.created_at)}
      </span>

      {context.length > 0 ? (
        <div style={{ display: "grid", gap: 2 }}>
          <span style={{ fontSize: 12, fontWeight: 600 }}>{t("field.notifications.source")}</span>
          {context.map(([key, value]) => (
            <span key={key} style={{ fontSize: 12, color: fieldColors.textMuted }}>
              {key}: <code style={{ userSelect: "all" }}>{value}</code>
            </span>
          ))}
          <span style={{ fontSize: 12, color: fieldColors.textMuted }}>
            {t("field.notifications.sourceNoLink")}
          </span>
        </div>
      ) : null}

      {row.is_read ? null : (
        <button
          type="button"
          className="bhfl-btn"
          disabled={busy}
          onClick={() => onRead(row.id)}
        >
          {t("field.notifications.markRead")}
        </button>
      )}
    </li>
  );
}
