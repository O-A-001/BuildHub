"use client";

// Саҳифаи ТАФСИЛОТИ фаъолият.
//
// ЧОР ҚАРОРИ АСОСӢ:
//
// 1. ТУГМАҲО АЗ СЕРВЕР. Панели амалҳо `CrmAllowedActions` аст: он
//    `GET /crm/activities/{id}/allowed-actions/`-ро мехонад ва танҳо он амалҳоеро
//    нишон медиҳад, ки сервер иҷозат додааст. Дар ин файл ягон шарти намуди
//    «агар ҳолат `planned` бошад» НЕСТ ва набояд пайдо шавад.
//
// 2. `expected_version` АЗ ҶАВОБИ ОХИРИН. Панел `row_version`-и тозаро
//    (`onRowVersion`) медиҳад ва маҳз он ба ҳар mutation меравад. Пас аз ҳар
//    амал `refreshToken` зиёд мешавад ва панел рӯйхати навро мегирад.
//
// 3. 409 `stale_version` -> `CrmVersionConflictDialog`. Дигар хатоҳои 409
//    (низои домен) ба он намеафтанд — ҷудокунӣ дар `isStaleVersionError` аст.
//
// 4. ҲОЛАТҲОИ ПУРРА: боркунӣ / хато / «дастрасӣ нест» / «ёфт нашуд» / муваффақ.
//    404 ва 403 ҷудо коркард мешаванд, зеро ҷавоби «сатр нест» ва «иҷозат нест»
//    ду роҳи ҳалли гуногун доранд.

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  CrmActivity,
  CrmActivityHistoryEntry,
  Paginated,
  TimelineEvent,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmDataTable,
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPriorityBadge,
  CrmStatusBadge,
  CrmTimeline,
  crmColors,
  type CrmColumn,
} from "../../../../features/crm/shared/components";
import { panelStyle } from "../../../../features/crm/shared/components/styles";
import {
  isForbiddenError,
  isNotFoundError,
  useCrmError,
} from "../../../../features/crm/shared/errors";
import {
  useCrmDictionaries,
  useCrmQuery,
  useCrmRealtimeEvent,
} from "../../../../features/crm/shared/hooks";
import {
  CrmAllowedActions,
  CrmPermissionGuard,
  CrmVersionConflictDialog,
} from "../../../../features/crm/shared/stateful";
import { useCompanyTimeZone } from "../../../../features/crm/calendar/useCompanyTimeZone";
import { ZonedDateTime } from "../../../../features/crm/calendar/ZonedDateTime";
import {
  ActivityCancelDialog,
  ActivityCompleteDialog,
  ActivityReopenDialog,
  ActivityRescheduleDialog,
  ActivityUpdateDialog,
} from "../../../../features/crm/activities/ActivityDialogs";
import { NotesPanel } from "../../../../features/crm/activities/NotesPanel";

/** Кадом диалог кушода аст. */
type OpenDialog = "complete" | "cancel" | "reschedule" | "reopen" | "update" | null;

export default function CrmActivityDetailRoute() {
  const { t } = useLocale();
  return (
    <CrmPermissionGuard permission="crm_activity.view">
      <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
        <ActivityDetailPage />
      </Suspense>
    </CrmPermissionGuard>
  );
}

function ActivityDetailPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const { timeZone } = useCompanyTimeZone();

  const params = useParams();
  const raw = params.activityId;
  const activityId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [rowVersion, setRowVersion] = useState<number | null>(null);
  const [actionsToken, setActionsToken] = useState(0);
  const [staleError, setStaleError] = useState<unknown>(null);

  const detail = useCrmQuery<CrmActivity>(
    (signal) => {
      void signal;
      return client.crm.activities.get(activityId);
    },
    { enabled: activityId !== "", deps: [activityId] }
  );

  const history = useCrmQuery<Paginated<CrmActivityHistoryEntry>>(
    (signal) => {
      void signal;
      return client.crm.activities.history(activityId, { page_size: 20 });
    },
    { enabled: activityId !== "", deps: [activityId, actionsToken] }
  );

  const activity = detail.data;

  // Лентаи рӯйдодҳо танҳо он гоҳ маъно дорад, ки фаъолият ба объекти CRM
  // пайваст бошад: `/crm/timeline/` филтри «аз рӯи фаъолият» надорад.
  const timelineKey = activity?.opportunity ?? activity?.lead ?? activity?.contact ?? null;
  const timelineKind = activity?.opportunity
    ? "opportunity"
    : activity?.lead
      ? "lead"
      : "contact";

  const timeline = useCrmQuery<Paginated<TimelineEvent>>(
    (signal) => {
      void signal;
      if (timelineKey === null) return Promise.resolve(emptyPage<TimelineEvent>());
      return client.crm.activities.timeline.list({
        [timelineKind]: timelineKey,
        page_size: 20,
      });
    },
    { enabled: timelineKey !== null, deps: [timelineKey, timelineKind, actionsToken] }
  );

  const { reload: reloadDetail } = detail;

  const afterAction = useCallback(
    (updated: CrmActivity) => {
      setDialog(null);
      setStaleError(null);
      detail.setData(updated);
      setRowVersion(updated.row_version);
      setActionsToken((token) => token + 1);
    },
    [detail]
  );

  // Ҳангоми ихтилофи версия диалоги амал ПӮШИДА мешавад: вагарна ду диалог бо
  // ҲАМОН як паём рӯи ҳам меистоданд ва корбар намедонист, ки ба кадомаш ҷавоб
  // диҳад. Идора ба `CrmVersionConflictDialog` мегузарад.
  const onStale = useCallback((error: unknown) => {
    setDialog(null);
    setStaleError(error);
  }, []);

  useCrmRealtimeEvent("activity.", reloadDetail);

  if (activityId === "") {
    return <CrmErrorState variant="notFound" />;
  }

  if (detail.loading && activity === null) {
    return <CrmLoadingState variant="panel" label={t("crm.common.loading")} />;
  }

  if (detail.error !== null && detail.error !== undefined) {
    if (isNotFoundError(detail.error)) {
      return (
        <CrmErrorState
          variant="notFound"
          requestId={null}
          action={<Link href="/crm/activities">{t("crm.common.back")}</Link>}
        />
      );
    }
    if (isForbiddenError(detail.error)) {
      return <CrmErrorState variant="forbidden" />;
    }
    return (
      <CrmErrorState message={message(detail.error)} onRetry={detail.reload} />
    );
  }

  if (activity === null) {
    return <CrmErrorState variant="notFound" />;
  }

  // `row_version`-и панел авлотар аст: он баъди ҳар амал аз нав хонда мешавад.
  const expectedVersion = rowVersion ?? activity.row_version;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={activity.subject === "" ? t("crm.activities.untitled") : activity.subject}
        subtitle={t("crm.activities.detailTitle")}
        backHref="/crm/activities"
        badges={
          <span className="row" style={{ gap: 6 }}>
            <CrmStatusBadge
              code={activity.status}
              label={dictionaries.label("activity", activity.status)}
            />
            <CrmPriorityBadge
              code={activity.priority}
              label={dictionaries.label("LeadPriority", activity.priority)}
            />
            {activity.is_overdue ? (
              <CrmStatusBadge label={t("crm.activities.badge.overdue")} tone="danger" />
            ) : null}
            {activity.is_private ? (
              <CrmStatusBadge label={t("crm.activities.badge.private")} tone="warning" />
            ) : null}
          </span>
        }
        actions={
          <CrmAllowedActions
            kind="activity"
            id={activityId}
            refreshToken={actionsToken}
            onRowVersion={setRowVersion}
            load={(apiClient, id) => apiClient.crm.activities.allowedActions(id)}
            items={[
              {
                action: "update",
                label: t("crm.activities.action.update"),
                onSelect: () => setDialog("update"),
              },
              {
                action: "complete",
                label: t("crm.activities.action.complete"),
                onSelect: () => setDialog("complete"),
              },
              {
                action: "reschedule",
                label: t("crm.activities.action.reschedule"),
                onSelect: () => setDialog("reschedule"),
              },
              {
                action: "reopen",
                label: t("crm.activities.action.reopen"),
                onSelect: () => setDialog("reopen"),
              },
              {
                action: "cancel",
                label: t("crm.activities.action.cancel"),
                danger: true,
                onSelect: () => setDialog("cancel"),
              },
            ]}
          />
        }
      />

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <DetailRow label={t("crm.activities.field.type")}>
          {dictionaries.label("activityType", activity.activity_type)}
        </DetailRow>
        <DetailRow label={t("crm.activities.field.schedule")}>
          <ZonedDateTime
            value={activity.scheduled_start}
            to={activity.scheduled_end}
            timeZone={timeZone}
            tone={activity.is_overdue ? "danger" : "default"}
          />
        </DetailRow>
        <DetailRow label={t("crm.activities.field.description")}>
          {activity.description === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {activity.description}
            </span>
          )}
        </DetailRow>
        <DetailRow label={t("crm.activities.field.location")}>
          {activity.location === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            activity.location
          )}
        </DetailRow>
        {activity.meeting_link === "" ? null : (
          <DetailRow label={t("crm.activities.field.meetingLink")}>
            <a href={activity.meeting_link} rel="noreferrer noopener" target="_blank">
              {activity.meeting_link}
            </a>
          </DetailRow>
        )}
        <DetailRow label={t("crm.activities.field.outcome")}>
          {activity.outcome === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {activity.outcome}
            </span>
          )}
        </DetailRow>
        <DetailRow label={t("crm.activities.field.nextAction")}>
          {activity.next_action === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            activity.next_action
          )}
        </DetailRow>
        <DetailRow label={t("crm.activities.field.links")}>
          <span className="row" style={{ gap: 10 }}>
            {activity.contact !== null ? (
              <Link href={`/crm/contacts/${activity.contact}`}>
                {t("crm.activities.field.contact")}
              </Link>
            ) : null}
            {activity.lead !== null ? (
              <Link href={`/crm/leads/${activity.lead}`}>{t("crm.activities.field.lead")}</Link>
            ) : null}
            {activity.opportunity !== null ? (
              <Link href={`/crm/opportunities/${activity.opportunity}`}>
                {t("crm.activities.field.opportunity")}
              </Link>
            ) : null}
            {activity.contact === null &&
            activity.lead === null &&
            activity.opportunity === null ? (
              <span className="muted">{t("crm.common.none")}</span>
            ) : null}
          </span>
        </DetailRow>
        <DetailRow label={t("crm.activities.field.createdAt")}>
          <ZonedDateTime value={activity.created_at} timeZone={timeZone} />
        </DetailRow>
      </section>

      <HistoryPanel
        rows={history.data?.results ?? []}
        loading={history.loading}
        error={history.error === null || history.error === undefined ? null : message(history.error)}
        onRetry={history.reload}
        timeZone={timeZone}
      />

      {timelineKey !== null ? (
        <section className="stack" style={{ ...panelStyle, gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.timeline.title")}</h2>
          <CrmTimeline
            events={timeline.data?.results ?? []}
            loading={timeline.loading}
            error={
              timeline.error === null || timeline.error === undefined
                ? null
                : message(timeline.error)
            }
            onRetry={timeline.reload}
          />
        </section>
      ) : null}

      <NotesPanel
        timeZone={timeZone}
        contact={activity.contact ?? undefined}
        lead={activity.lead ?? undefined}
        opportunity={activity.opportunity ?? undefined}
      />

      <ActivityUpdateDialog
        open={dialog === "update"}
        activity={activity}
        activityId={activityId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ActivityCompleteDialog
        open={dialog === "complete"}
        activityId={activityId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ActivityCancelDialog
        open={dialog === "cancel"}
        activityId={activityId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ActivityReopenDialog
        open={dialog === "reopen"}
        activityId={activityId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ActivityRescheduleDialog
        open={dialog === "reschedule"}
        activityId={activityId}
        expectedVersion={expectedVersion}
        timeZone={timeZone}
        currentStart={activity.scheduled_start}
        currentEnd={activity.scheduled_end}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />

      <CrmVersionConflictDialog
        error={staleError}
        onReload={() => {
          setStaleError(null);
          setActionsToken((token) => token + 1);
          detail.reload();
        }}
        onDismiss={() => setStaleError(null)}
      />
    </div>
  );
}

/** Сатри «ном — қимат» бо тартиби устувор. */
function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
      <span style={{ minWidth: 160, fontSize: 12, color: crmColors.textMuted }}>{label}</span>
      <span style={{ minWidth: 0 }}>{children}</span>
    </div>
  );
}

/** Таърихи append-only-и гузаришҳо. */
function HistoryPanel({
  rows,
  loading,
  error,
  onRetry,
  timeZone,
}: {
  rows: readonly CrmActivityHistoryEntry[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  timeZone: string;
}) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<CrmActivityHistoryEntry>> = useMemo(
    () => [
      {
        key: "created_at",
        header: t("crm.activities.field.createdAt"),
        render: (row) => <ZonedDateTime value={row.created_at} timeZone={timeZone} />,
      },
      {
        key: "from",
        header: t("crm.activities.history.from"),
        render: (row) =>
          row.from_status === "" ? (
            <span className="muted">{t("crm.common.none")}</span>
          ) : (
            dictionaries.label("activity", row.from_status)
          ),
      },
      {
        key: "to",
        header: t("crm.activities.history.to"),
        render: (row) => dictionaries.label("activity", row.to_status),
      },
      {
        key: "reason",
        header: t("crm.activities.field.reason"),
        hideOnMobile: true,
        render: (row) =>
          row.reason === "" ? <span className="muted">{t("crm.common.none")}</span> : row.reason,
      },
      {
        key: "source",
        header: t("crm.activities.history.source"),
        hideOnMobile: true,
        render: (row) => dictionaries.label("CRMHistorySource", row.source),
      },
    ],
    [dictionaries, t, timeZone]
  );

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.activities.history.title")}</h2>
      <CrmDataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("crm.activities.history.title")}
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle={t("crm.activities.history.empty")}
        emptyHint={t("crm.activities.history.emptyHint")}
      />
    </section>
  );
}

/** Саҳифаи холии `Paginated<T>` — барои ҳолати «пайванд нест». */
function emptyPage<T>(): Paginated<T> {
  return { count: 0, next: null, previous: null, results: [] };
}
