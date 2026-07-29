"use client";

// Саҳифаи deal — `/crm/opportunities/[opportunityId]`.
//
// *** ЧАҲОР ДАРХОСТ ВА ЧАРО МАҲЗ ОНҲО ***
//   1. `GET /crm/opportunities/{id}/` — худи объект ва `row_version`;
//   2. `GET .../allowed-actions/` — ЯГОНА манбаи тугмаҳо ва марҳилаҳо. Ҳеҷ
//      гузариш дар frontend ҳисоб намешавад;
//   3. `GET .../history/` — таърихи марҳила, ҳолат ва таъинот;
//   4. `GET /crm/timeline/?opportunity=…` — рӯйдодҳои ҲАМАИ объектҳои марбут
//      (таваҷҷуҳ ба объект, намоиш, банд, фаъолият, ёддошт). Маҳз ин дархост
//      ба саволи «дар ин deal чӣ шуд?» ҷавоб медиҳад, ва он ЯК дархост аст —
//      на панҷ дархост ба панҷ домени ҳамсоя.
//
// *** ТАЛАБОТИ МАРҲИЛА ***
// `allowed_stages[].missing` мегӯяд, ки барои ҳар марҳила чӣ намерасад:
// «банди фаъоли объект», «намоиши анҷомёфта», «нархи қайдшуда». Ҳамин рӯйхат
// ҳам панели марҳилаҳо ва ҳам диалоги гузаришро ғизо медиҳад — корбар ПЕШ аз
// пахши тугма мебинад, ки чӣ кор бояд кунад.
//
// *** БАЪДИ ҲАР MUTATION ***
// `row_version` ва рӯйхати амалҳо кӯҳна мешаванд. Ба ҷои «навсозии саҳифа» як
// рақами `refreshToken` зиёд мешавад ва ҳар се дархости вобаста аз нав хонда
// мешаванд — ҳамон қоидаи `CrmAllowedActions`.

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@buildhub/auth";
import type {
  OpportunityDetail,
  OpportunityStageHistoryItem,
  TimelineEvent,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";
import {
  CrmErrorState,
  CrmLoadingState,
  CrmPageHeader,
  CrmPermissionGuard,
  CrmStatusBadge,
  CrmTimeline,
  CrmVersionConflictDialog,
  crmColors,
  isNotFoundError,
  isStaleVersionError,
  panelStyle,
  useCrmDictionaries,
  useCrmError,
  useCrmMutation,
  useCrmQuery,
} from "../../../../features/crm/shared";
import {
  AllowedStagesPanel,
  AssignDialog,
  MarkLostDialog,
  MarkWonDialog,
  OPPORTUNITIES_HREF,
  OPPORTUNITY_ENUMS,
  OPPORTUNITY_PERMISSIONS,
  OpportunityHistory,
  OpportunitySummary,
  StageChangeDialog,
  missingRequirementsFromError,
  opportunityEditHref,
  opportunityTimelineHref,
  useOpportunityActions,
  useOpportunityRow,
} from "../../../../features/crm/opportunities";

/** Чанд рӯйдоди охирин дар саҳифаи deal; лентаи пурра саҳифаи худро дорад. */
const TIMELINE_PREVIEW = 10;
const HISTORY_PAGE_SIZE = 20;

function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

type OpenDialog = "stage" | "assign" | "won" | "lost" | null;

export default function OpportunityDetailPage() {
  const { t } = useLocale();
  const { client } = useAuth();
  const params = useParams();
  const crmError = useCrmError();
  const dictionaries = useCrmDictionaries();

  const opportunityId = routeParam(params.opportunityId);

  const [refreshToken, setRefreshToken] = useState(0);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [stageTarget, setStageTarget] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<unknown>(null);
  const [actionError, setActionError] = useState<unknown>(null);

  const detailQuery = useCrmQuery<OpportunityDetail>(
    () => client.crm.opportunities.get(opportunityId),
    { enabled: opportunityId !== "", deps: [opportunityId, refreshToken] }
  );
  const detail = detailQuery.data;

  const actions = useOpportunityActions(opportunityId === "" ? null : opportunityId, {
    refreshToken,
  });

  const rowState = useOpportunityRow(detail);

  const historyQuery = useCrmQuery<OpportunityStageHistoryItem[]>(
    async () => {
      const page = await client.crm.opportunities.history(opportunityId, {
        page: 1,
        page_size: HISTORY_PAGE_SIZE,
      });
      return page.results;
    },
    { enabled: opportunityId !== "", deps: [opportunityId, refreshToken] }
  );

  const timelineQuery = useCrmQuery<TimelineEvent[]>(
    async () => {
      const page = await client.crm.opportunities.timeline(opportunityId, {
        page: 1,
        page_size: TIMELINE_PREVIEW,
      });
      return page.results;
    },
    { enabled: opportunityId !== "", deps: [opportunityId, refreshToken] }
  );

  /** Ҳама чизи вобаста ба `row_version`-ро аз нав мехонад. */
  const refreshAll = useCallback(() => {
    setRefreshToken((token) => token + 1);
  }, []);

  /** Натиҷаи ягонаи ҳар mutation: диалогро бастан ва маълумотро нав кардан. */
  const handleSuccess = useCallback(() => {
    setDialog(null);
    setStageTarget(null);
    setActionError(null);
    refreshAll();
  }, [refreshAll]);

  const handleError = useCallback((error: unknown) => {
    setActionError(error);
    if (!isStaleVersionError(error)) return;
    // Ихтилофи версия ЯГОНА соҳиби худро дорад — `CrmVersionConflictDialog`.
    // Диалоги амал пӯшида мешавад, вагарна ҳамон паём ду бор дар экран
    // мебуд ва корбар намедонист, ки кадомашро бовар кунад.
    setConflictError(error);
    setDialog(null);
    setStageTarget(null);
  }, []);

  const expectedVersion = useCallback((): number => {
    // `allowed-actions` навтарин манбаи версия аст (он баъди ҳар mutation аз
    // нав хонда мешавад); худи объект манбаи захиравӣ.
    if (actions.rowVersion !== null) return actions.rowVersion;
    if (detail !== null) return detail.row_version;
    return -1;
  }, [actions.rowVersion, detail]);

  const changeStage = useCrmMutation<[string, string], OpportunityDetail>(
    (stageId, reason) =>
      client.crm.opportunities.changeStage(
        opportunityId,
        reason === "" ? { to_stage: stageId } : { to_stage: stageId, reason },
        expectedVersion()
      ),
    { onSuccess: handleSuccess, onError: handleError }
  );

  const assign = useCrmMutation<[string, string], OpportunityDetail>(
    (assignedTo, reason) =>
      client.crm.opportunities.assign(
        opportunityId,
        reason === "" ? { assigned_to: assignedTo } : { assigned_to: assignedTo, reason },
        expectedVersion()
      ),
    { onSuccess: handleSuccess, onError: handleError }
  );

  const markWon = useCrmMutation<[string, string], OpportunityDetail>(
    (reason, reference) =>
      client.crm.opportunities.markWon(
        opportunityId,
        { reason, external_reference: reference },
        expectedVersion()
      ),
    { onSuccess: handleSuccess, onError: handleError }
  );

  const markLost = useCrmMutation<[string, string, string], OpportunityDetail>(
    (reason, lostReasonId, comment) =>
      client.crm.opportunities.markLost(
        opportunityId,
        comment === ""
          ? { reason, lost_reason: lostReasonId }
          : { reason, lost_reason: lostReasonId, lost_comment: comment },
        expectedVersion()
      ),
    { onSuccess: handleSuccess, onError: handleError }
  );

  const missingFromStageError = useMemo(
    () => missingRequirementsFromError(changeStage.error),
    [changeStage.error]
  );

  const lostReasons = useMemo(
    () => dictionaries.data.lostReasons.filter((row) => row.is_active),
    [dictionaries.data.lostReasons]
  );

  if (detailQuery.loading && detail === null) {
    return <CrmLoadingState variant="panel" label={t("crm.common.loading")} />;
  }

  if (detailQuery.error !== null && detail === null) {
    const notFound = isNotFoundError(detailQuery.error);
    return (
      <CrmErrorState
        variant={notFound ? "notFound" : "error"}
        title={notFound ? t("crm.opportunities.notFound") : undefined}
        hint={notFound ? t("crm.opportunities.notFoundHint") : undefined}
        message={crmError.message(detailQuery.error)}
        requestId={crmError.requestId(detailQuery.error)}
        onRetry={detailQuery.reload}
        action={
          <Link href={OPPORTUNITIES_HREF} className="crm-focusable">
            {t("crm.opportunities.backToList")}
          </Link>
        }
      />
    );
  }

  if (detail === null) return null;

  const title = detail.title === "" ? t("crm.opportunities.untitled") : detail.title;
  // «Хотимаёфта» аз ФАКТҲОи сервер ҳисоб мешавад (лаҳзаи бурд/бохт/бойгонӣ), на
  // аз рӯйхати холии амалҳо: рӯйхат метавонад аз набудани ИҶОЗАТ низ холӣ бошад,
  // ва он гоҳ deal-и комилан кушода «хотимаёфта» намуд мекард.
  const closed =
    detail.won_at !== null || detail.lost_at !== null || detail.archived_at !== null;

  return (
    <CrmPermissionGuard permission={OPPORTUNITY_PERMISSIONS.view}>
      <div className="stack" style={{ gap: 16 }}>
        <CrmPageHeader
          title={title}
          subtitle={t("crm.opportunities.detailTitle")}
          backHref={OPPORTUNITIES_HREF}
          backLabel={t("crm.opportunities.backToList")}
          badges={
            <>
              <CrmStatusBadge
                label={dictionaries.label(OPPORTUNITY_ENUMS.status, detail.status)}
                code={detail.status}
              />
              {closed ? (
                <CrmStatusBadge
                  label={t("crm.opportunities.closed")}
                  tone="muted"
                  title={t("crm.opportunities.closedHint")}
                />
              ) : null}
            </>
          }
          actions={
            // `role="group"` бо номи «Амалҳо» — ҳамон қарордоди
            // `CrmAllowedActions`. Локатори ҳар тугма коди backend аст
            // (`crm-action-<код>`), на матни тарҷумашаванда.
            <div
              role="group"
              aria-label={t("crm.common.actions")}
              style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
            >
              {actions.can("update") ? (
                <Link
                  href={opportunityEditHref(detail.id)}
                  className="crm-focusable"
                  data-testid="crm-action-update"
                >
                  {t("crm.opportunities.actionEdit")}
                </Link>
              ) : null}
              {actions.can("assign") ? (
                <button
                  type="button"
                  className="crm-focusable"
                  data-testid="crm-action-assign"
                  onClick={() => setDialog("assign")}
                >
                  {t("crm.opportunities.actionAssign")}
                </button>
              ) : null}
              {actions.can("mark_won") ? (
                <button
                  type="button"
                  className="crm-focusable"
                  data-testid="crm-action-mark_won"
                  onClick={() => setDialog("won")}
                >
                  {t("crm.opportunities.actionMarkWon")}
                </button>
              ) : null}
              {actions.can("mark_lost") ? (
                <button
                  type="button"
                  className="crm-focusable"
                  data-testid="crm-action-mark_lost"
                  onClick={() => setDialog("lost")}
                >
                  {t("crm.opportunities.actionMarkLost")}
                </button>
              ) : null}
              <Link href={opportunityTimelineHref(detail.id)} className="crm-focusable">
                {t("crm.opportunities.actionTimeline")}
              </Link>
            </div>
          }
        />

        {actionError !== null && !isStaleVersionError(actionError) ? (
          <p role="alert" style={{ margin: 0, color: crmColors.danger, fontWeight: 600 }}>
            {crmError.message(actionError)}
          </p>
        ) : null}

        {actions.error !== null ? (
          <CrmErrorState
            compact
            message={crmError.message(actions.error)}
            onRetry={actions.reload}
          />
        ) : null}

        <OpportunitySummary detail={detail} row={rowState.row} />

        <AllowedStagesPanel
          stages={actions.stages}
          loading={actions.loading}
          disabled={changeStage.loading}
          onMove={(stageId) => {
            setStageTarget(stageId);
            setActionError(null);
            setDialog("stage");
          }}
        />

        <section style={panelStyle} aria-labelledby="op-section-history">
          <h2 id="op-section-history" style={{ margin: "0 0 12px", fontSize: 16 }}>
            {t("crm.opportunities.sectionHistory")}
          </h2>
          <OpportunityHistory
            rows={historyQuery.data ?? []}
            loading={historyQuery.loading}
            error={historyQuery.error === null ? null : crmError.message(historyQuery.error)}
            onRetry={historyQuery.reload}
          />
        </section>

        <section style={panelStyle} aria-labelledby="op-section-timeline">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              marginBottom: 12,
            }}
          >
            <h2 id="op-section-timeline" style={{ margin: 0, fontSize: 16 }}>
              {t("crm.opportunities.sectionTimeline")}
            </h2>
            <Link href={opportunityTimelineHref(detail.id)} className="crm-focusable">
              {t("crm.common.more")}
            </Link>
          </div>
          <CrmTimeline
            events={timelineQuery.data ?? []}
            loading={timelineQuery.loading}
            error={timelineQuery.error === null ? null : crmError.message(timelineQuery.error)}
            onRetry={timelineQuery.reload}
            emptyTitle={t("crm.opportunities.timelineEmpty")}
            emptyHint={t("crm.opportunities.timelineEmptyHint")}
          />
        </section>

        <StageChangeDialog
          open={dialog === "stage"}
          stages={actions.stages}
          initialStageId={stageTarget}
          missingFromError={missingFromStageError?.missing ?? null}
          errorStageId={
            missingFromStageError === null
              ? null
              : (actions.stages.find((stage) => stage.code === missingFromStageError.stage)
                  ?.stage_id ?? null)
          }
          pending={changeStage.loading}
          error={
            changeStage.error === null || missingFromStageError !== null
              ? null
              : crmError.message(changeStage.error)
          }
          onConfirm={(stageId, reason) => void changeStage.mutate(stageId, reason)}
          onCancel={() => {
            setDialog(null);
            setStageTarget(null);
            changeStage.reset();
          }}
        />

        <AssignDialog
          open={dialog === "assign"}
          pending={assign.loading}
          error={assign.error === null ? null : crmError.message(assign.error)}
          fieldErrors={crmError.fieldErrors(assign.error)}
          currentAssignee={detail.assigned_to}
          onConfirm={(assignedTo, reason) => void assign.mutate(assignedTo, reason)}
          onCancel={() => {
            setDialog(null);
            assign.reset();
          }}
        />

        <MarkWonDialog
          open={dialog === "won"}
          pending={markWon.loading}
          error={markWon.error === null ? null : crmError.message(markWon.error)}
          fieldErrors={crmError.fieldErrors(markWon.error)}
          onConfirm={(reason, reference) => void markWon.mutate(reason, reference)}
          onCancel={() => {
            setDialog(null);
            markWon.reset();
          }}
        />

        <MarkLostDialog
          open={dialog === "lost"}
          pending={markLost.loading}
          error={markLost.error === null ? null : crmError.message(markLost.error)}
          fieldErrors={crmError.fieldErrors(markLost.error)}
          lostReasons={lostReasons}
          onConfirm={(reason, lostReasonId, comment) =>
            void markLost.mutate(reason, lostReasonId, comment)
          }
          onCancel={() => {
            setDialog(null);
            markLost.reset();
          }}
        />

        <CrmVersionConflictDialog
          error={conflictError}
          onReload={() => {
            setConflictError(null);
            setActionError(null);
            refreshAll();
          }}
          onDismiss={() => setConflictError(null)}
        />
      </div>
    </CrmPermissionGuard>
  );
}
