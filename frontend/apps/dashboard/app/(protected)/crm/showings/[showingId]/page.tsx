"use client";

// Саҳифаи ТАФСИЛОТИ намоиши объект.
//
// ЧОР ҚАРОРИ АСОСӢ:
//
// 1. ТУГМАҲО АЗ СЕРВЕР (`CrmAllowedActions`). Ҳеҷ шарти намуди «агар ҳолат
//    `scheduled` бошад» дар ин файл НЕСТ. Диққат: коди амали «мизоҷ наомад» дар
//    ҷавоби сервер бо ЗЕРХАТ аст (`mark_no_show`), гарчанде роҳи URL бо ТИРЕ
//    навишта мешавад — ин фарқи ҳақиқии backend аст.
//
// 2. ҲАР ҶАВОБИ MUTATION `warnings` дорад ва он ОШКОРО нишон дода мешавад:
//    бархӯрди ҷадвал ва сиёсати ҳолати объект хато нестанд, вале бесадо мондани
//    онҳо камбудии ҷиддӣ мебуд.
//
// 3. 409 `stale_version` -> `CrmVersionConflictDialog`; дигар 409-ҳо (низои
//    домен) ба он намеафтанд.
//
// 4. Ҳолатҳои пурра: боркунӣ / хато / «дастрасӣ нест» / «ёфт нашуд» / муваффақ.

import { Suspense, useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  ContactRef,
  CrmShowing,
  CrmShowingHistoryEntry,
  CrmShowingWarning,
  CrmShowingWithWarnings,
  Paginated,
  UnitDetail,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmDataTable,
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmStatusBadge,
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
  ShowingCancelDialog,
  ShowingCompleteDialog,
  ShowingConfirmDialog,
  ShowingNoShowDialog,
  ShowingRescheduleDialog,
  ShowingUpdateDialog,
} from "../../../../features/crm/showings/ShowingDialogs";
import { ShowingWarnings } from "../../../../features/crm/showings/ShowingWarnings";

type OpenDialog =
  | "update"
  | "confirm"
  | "complete"
  | "cancel"
  | "reschedule"
  | "no_show"
  | null;

export default function CrmShowingDetailRoute() {
  const { t } = useLocale();
  return (
    <CrmPermissionGuard permission="crm_showing.view">
      <Suspense fallback={<CrmLoadingState variant="panel" label={t("crm.common.loading")} />}>
        <ShowingDetailPage />
      </Suspense>
    </CrmPermissionGuard>
  );
}

function ShowingDetailPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const { message } = useCrmError();
  const dictionaries = useCrmDictionaries();
  const { timeZone } = useCompanyTimeZone();

  const params = useParams();
  const raw = params.showingId;
  const showingId = typeof raw === "string" ? raw : (raw?.[0] ?? "");

  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [rowVersion, setRowVersion] = useState<number | null>(null);
  const [actionsToken, setActionsToken] = useState(0);
  const [staleError, setStaleError] = useState<unknown>(null);
  const [warnings, setWarnings] = useState<readonly CrmShowingWarning[]>([]);

  const detail = useCrmQuery<CrmShowing>(
    (signal) => {
      void signal;
      return client.crm.showings.get(showingId);
    },
    { enabled: showingId !== "", deps: [showingId] }
  );

  const history = useCrmQuery<Paginated<CrmShowingHistoryEntry>>(
    (signal) => {
      void signal;
      return client.crm.showings.history(showingId, { page_size: 20 });
    },
    { enabled: showingId !== "", deps: [showingId, actionsToken] }
  );

  const showing = detail.data;
  const { setData, reload: reloadDetail } = detail;

  // --- номи хондашавандаи объект ва муштарӣ ---------------------------------
  //
  // Ду дархости КӮТОҲ ва танҳо баъди омадани худи намоиш. Онҳо ҳолати хатои
  // худро ба саҳифа НАМЕБАРОРАНД: агар яке афтад, сатр ба идентификатор
  // бармегардад ва саҳифа кор мекунад — ном маълумоти ёрирасон аст, на шарти
  // кушодани намоиш.
  const unitId = showing?.unit ?? "";
  const contactId = showing?.contact ?? "";

  const unitRef = useCrmQuery<UnitDetail>(
    (signal) => {
      void signal;
      return client.getUnit(unitId);
    },
    { enabled: unitId !== "", deps: [unitId] }
  );
  const contactRef = useCrmQuery<ContactRef>(
    (signal) => {
      void signal;
      return client.crm.reservations.contact(contactId);
    },
    { enabled: contactId !== "", deps: [contactId] }
  );

  const unitLabel = unitRef.data?.number ?? unitId;
  const contactLabel = contactRef.data?.display_name ?? contactId;

  // `CrmShowingWithWarnings` ҳамаи майдонҳои `CrmShowing`-ро дар бар мегирад
  // (он ӯро васеъ мекунад), бинобар ин сатр бе дархости иловагӣ ва БЕ ЯГОН cast
  // нав мешавад.
  const afterAction = useCallback(
    (result: CrmShowingWithWarnings) => {
      setDialog(null);
      setStaleError(null);
      setWarnings(result.warnings);
      setRowVersion(result.row_version);
      setData(result);
      setActionsToken((token) => token + 1);
    },
    [setData]
  );

  // Ҳангоми ихтилофи версия диалоги амал ПӮШИДА мешавад — вагарна ду диалог бо
  // ҳамон як паём рӯи ҳам меистоданд.
  const onStale = useCallback((error: unknown) => {
    setDialog(null);
    setStaleError(error);
  }, []);

  useCrmRealtimeEvent("showing.", reloadDetail);

  if (showingId === "") return <CrmErrorState variant="notFound" />;

  if (detail.loading && showing === null) {
    return <CrmLoadingState variant="panel" label={t("crm.common.loading")} />;
  }

  if (detail.error !== null && detail.error !== undefined) {
    if (isNotFoundError(detail.error)) {
      return (
        <CrmErrorState
          variant="notFound"
          action={<Link href="/crm/showings">{t("crm.common.back")}</Link>}
        />
      );
    }
    if (isForbiddenError(detail.error)) return <CrmErrorState variant="forbidden" />;
    return <CrmErrorState message={message(detail.error)} onRetry={detail.reload} />;
  }

  if (showing === null) return <CrmErrorState variant="notFound" />;

  const expectedVersion = rowVersion ?? showing.row_version;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <CrmPageHeader
        title={t("crm.showings.detailTitle")}
        subtitle={t("crm.showings.subtitle")}
        backHref="/crm/showings"
        badges={
          <CrmStatusBadge
            code={showing.status}
            label={dictionaries.label("showing", showing.status)}
          />
        }
        actions={
          <CrmAllowedActions
            kind="showing"
            id={showingId}
            refreshToken={actionsToken}
            onRowVersion={setRowVersion}
            load={(apiClient, id) => apiClient.crm.showings.allowedActions(id)}
            items={[
              {
                action: "update",
                label: t("crm.showings.action.update"),
                onSelect: () => setDialog("update"),
              },
              {
                action: "confirm",
                label: t("crm.showings.action.confirm"),
                onSelect: () => setDialog("confirm"),
              },
              {
                action: "complete",
                label: t("crm.showings.action.complete"),
                onSelect: () => setDialog("complete"),
              },
              {
                action: "reschedule",
                label: t("crm.showings.action.reschedule"),
                onSelect: () => setDialog("reschedule"),
              },
              {
                // Коди амал дар ҷавоби сервер бо ЗЕРХАТ аст — роҳи URL бо тире.
                action: "mark_no_show",
                label: t("crm.showings.action.markNoShow"),
                danger: true,
                onSelect: () => setDialog("no_show"),
              },
              {
                action: "cancel",
                label: t("crm.showings.action.cancel"),
                danger: true,
                onSelect: () => setDialog("cancel"),
              },
            ]}
          />
        }
      />

      <ShowingWarnings warnings={warnings} onDismiss={() => setWarnings([])} />

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        {/*
          Матни истинод НОМ аст, на UUID.

          `ShowingSerializer` (тафсилот) танҳо `unit`/`contact`-и хом медиҳад —
          `unit_number` ва `contact_name` дар serializer-и РӮЙХАТ мемонанд.
          То ислоҳ саҳифа маҳз ҳамон идентификаторҳоро ҳамчун матни истинод чоп
          мекард: агент дар сатри «Объект» сатри
          `07f5e8fc-23c7-4eea-ad51-6e4eb109c79a`-ро медид ва намедонист, ки
          намоиш ба кадом хона таъин шудааст.
        */}
        <DetailRow label={t("crm.showings.field.unit")}>
          <Link href={`/units/${showing.unit}`}>{unitLabel}</Link>
        </DetailRow>
        <DetailRow label={t("crm.showings.field.contact")}>
          <Link href={`/crm/contacts/${showing.contact}`}>{contactLabel}</Link>
        </DetailRow>
        <DetailRow label={t("crm.showings.field.schedule")}>
          <ZonedDateTime
            value={showing.scheduled_start}
            to={showing.scheduled_end}
            timeZone={timeZone}
          />
        </DetailRow>
        <DetailRow label={t("crm.showings.field.location")}>
          {showing.meeting_location === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            showing.meeting_location
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.customerComment")}>
          {showing.customer_comment === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {showing.customer_comment}
            </span>
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.agentComment")}>
          {showing.agent_comment === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {showing.agent_comment}
            </span>
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.outcome")}>
          {showing.outcome === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            <span style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {showing.outcome}
            </span>
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.nextStep")}>
          {showing.next_step === "" ? (
            <span className="muted">{t("crm.common.notSet")}</span>
          ) : (
            showing.next_step
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.lead")}>
          {showing.lead === null ? (
            <span className="muted">{t("crm.common.none")}</span>
          ) : (
            <Link href={`/crm/leads/${showing.lead}`}>{showing.lead}</Link>
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.opportunity")}>
          {showing.opportunity === null ? (
            <span className="muted">{t("crm.common.none")}</span>
          ) : (
            <Link href={`/crm/opportunities/${showing.opportunity}`}>{showing.opportunity}</Link>
          )}
        </DetailRow>
        <DetailRow label={t("crm.showings.field.createdAt")}>
          <ZonedDateTime value={showing.created_at} timeZone={timeZone} />
        </DetailRow>
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {t("crm.showings.interest.notice")}
        </p>
      </section>

      <HistoryPanel
        rows={history.data?.results ?? []}
        loading={history.loading}
        error={history.error === null || history.error === undefined ? null : message(history.error)}
        onRetry={history.reload}
        timeZone={timeZone}
      />

      <ShowingUpdateDialog
        open={dialog === "update"}
        showing={showing}
        showingId={showingId}
        expectedVersion={expectedVersion}
        timeZone={timeZone}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ShowingConfirmDialog
        open={dialog === "confirm"}
        showingId={showingId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ShowingCompleteDialog
        open={dialog === "complete"}
        showingId={showingId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ShowingCancelDialog
        open={dialog === "cancel"}
        showingId={showingId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ShowingNoShowDialog
        open={dialog === "no_show"}
        showingId={showingId}
        expectedVersion={expectedVersion}
        onDone={afterAction}
        onStale={onStale}
        onClose={() => setDialog(null)}
      />
      <ShowingRescheduleDialog
        open={dialog === "reschedule"}
        showingId={showingId}
        expectedVersion={expectedVersion}
        timeZone={timeZone}
        currentStart={showing.scheduled_start}
        currentEnd={showing.scheduled_end}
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

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
      <span style={{ minWidth: 160, fontSize: 12, color: crmColors.textMuted }}>{label}</span>
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{children}</span>
    </div>
  );
}

function HistoryPanel({
  rows,
  loading,
  error,
  onRetry,
  timeZone,
}: {
  rows: readonly CrmShowingHistoryEntry[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  timeZone: string;
}) {
  const { t } = useLocale();
  const dictionaries = useCrmDictionaries();

  const columns: ReadonlyArray<CrmColumn<CrmShowingHistoryEntry>> = useMemo(
    () => [
      {
        key: "created_at",
        header: t("crm.showings.field.createdAt"),
        render: (row) => <ZonedDateTime value={row.created_at} timeZone={timeZone} />,
      },
      {
        key: "from",
        header: t("crm.showings.history.from"),
        render: (row) =>
          row.from_status === "" ? (
            <span className="muted">{t("crm.common.none")}</span>
          ) : (
            dictionaries.label("showing", row.from_status)
          ),
      },
      {
        key: "to",
        header: t("crm.showings.history.to"),
        render: (row) => dictionaries.label("showing", row.to_status),
      },
      {
        key: "reason",
        header: t("crm.showings.field.reason"),
        hideOnMobile: true,
        render: (row) =>
          row.reason === "" ? <span className="muted">{t("crm.common.none")}</span> : row.reason,
      },
      {
        key: "source",
        header: t("crm.showings.history.source"),
        hideOnMobile: true,
        render: (row) => dictionaries.label("CRMHistorySource", row.source),
      },
    ],
    [dictionaries, t, timeZone]
  );

  return (
    <section className="stack" style={{ ...panelStyle, gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>{t("crm.showings.history.title")}</h2>
      <CrmDataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("crm.showings.history.title")}
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle={t("crm.showings.history.empty")}
        emptyHint={t("crm.showings.history.emptyHint")}
      />
    </section>
  );
}
