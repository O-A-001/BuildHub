"use client";

// `/executive/risks/{id}` — тафсилоти хавф (Phase 10.5, §56, §110).
//
// ПАНҶ дархости ҶУДО: худи хавф, чораҳо, баҳогузориҳо, бознигариҳо ва
// таърихи ҳолат. Ҳар бахш ҳолати ХУДРО дорад — як бахш метавонад 403 гирад
// ва боқӣ кор кунад (ҳамон қарордоди §95).
//
// *** ГУЗАРИШ: САБАБ ДАР ДИАЛОГ, НА ДАР ФОРМАИ УМУМӢ ***
// `services_risk.transition_risk` барои `accepted|closed|cancelled` сабабро
// ҲАТМӢ мекунад, вале serializer онро ихтиёрӣ мегирад. Агар UI ин фарқро
// такрор намекард, роҳбар тугмаро мезад ва 422-и «сабаб ҳатмист»-ро мегирифт
// — форма аллакай пӯшида. Аз ин рӯ диалог ПЕШ аз фиристодан кушода мешавад ва
// тугмаи тасдиқ то пур шудани сабаб ғайрифаъол аст: дархости бе сабаб
// УМУМАН фиристода намешавад.
//
// *** 409 — ДИАЛОГИ НИЗОЪ, НА ПАЁМИ УМУМӢ ***
// `_check_version` версияи кӯҳнаро бо `EXECUTIVE_STALE_VERSION` рад мекунад.
// Паёми умумии «Хатогӣ» роҳбарро ба такрори ҳамон амал мебурд ва он боз рад
// мешуд. Диалоги ҷудо ЯГОНА роҳи ҳалро пешниҳод мекунад — навсозии сатр.

import { useParams } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveRisk,
  ExecutiveRiskAssessment,
  ExecutiveRiskMitigation,
  ExecutiveRiskReview,
  ExecutiveRiskStatusHistory,
  MitigationStatus,
  RiskStatus,
} from "@buildhub/types";
import { MITIGATION_STATUSES, RISK_TRANSITIONS } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_PERMISSIONS,
  EMPTY_TEXT,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  MITIGATION_STATUS_TONES,
  RISK_STATUS_TONES,
  RISK_TONES,
  controlStyle,
  countText,
  dateText,
  executiveRoutes,
  panelStyle,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
} from "../shared";
import { impactCode, likelihoodCode, reasonRequired } from "./format";

const SCORES = [1, 2, 3, 4, 5] as const;

export function ExecutiveRiskDetailView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();

  const routeParams = useParams();
  const raw = routeParams.riskId;
  const riskId = Array.isArray(raw) ? (raw[0] ?? "") : (raw ?? "");

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageRisks);
  const enabled = riskId !== "";

  const [conflict, setConflict] = useState(false);
  const [target, setTarget] = useState<RiskStatus | "">("");
  const [reason, setReason] = useState("");
  const [probability, setProbability] = useState(3);
  const [impact, setImpact] = useState(3);
  const [comment, setComment] = useState("");
  const [mitigationText, setMitigationText] = useState("");

  const risk = useExecutiveQuery<ExecutiveRisk>(
    (signal) => withSignal(signal, () => client.executive.risks.retrieve(riskId)),
    { enabled, deps: [riskId] }
  );

  const mitigations = useExecutiveQuery<ExecutiveRiskMitigation[]>(
    (signal) => withSignal(signal, () => client.executive.risks.mitigations(riskId)),
    { enabled, deps: [riskId], keepPreviousData: true }
  );

  const assessments = useExecutiveQuery<ExecutiveRiskAssessment[]>(
    (signal) => withSignal(signal, () => client.executive.risks.assessments(riskId)),
    { enabled, deps: [riskId], keepPreviousData: true }
  );

  const reviews = useExecutiveQuery<ExecutiveRiskReview[]>(
    (signal) => withSignal(signal, () => client.executive.risks.reviews(riskId)),
    { enabled, deps: [riskId], keepPreviousData: true }
  );

  const history = useExecutiveQuery<ExecutiveRiskStatusHistory[]>(
    (signal) => withSignal(signal, () => client.executive.risks.history(riskId)),
    { enabled, deps: [riskId], keepPreviousData: true }
  );

  /** Ҳар 409 диалоги низоъро мекушояд — ниг. эзоҳи модул. */
  const onConflict = (error: unknown): void => {
    if (errors.isConflict(error)) setConflict(true);
  };

  const assess = useExecutiveMutation(
    (body: { probability: number; impact: number; comment: string }) =>
      client.executive.risks.assess(riskId, body),
    {
      onSuccess: (updated: ExecutiveRisk) => {
        risk.setData(updated);
        setComment("");
        assessments.reload();
        reviews.reload();
      },
      onError: onConflict,
    }
  );

  const transition = useExecutiveMutation(
    (body: { to_status: RiskStatus; reason: string }, expectedVersion: number) =>
      client.executive.risks.transition(riskId, body, expectedVersion),
    {
      onSuccess: (updated: ExecutiveRisk) => {
        risk.setData(updated);
        setTarget("");
        setReason("");
        history.reload();
      },
      onError: onConflict,
    }
  );

  const addMitigation = useExecutiveMutation(
    (action: string) => client.executive.risks.createMitigation(riskId, { action }),
    {
      onSuccess: () => {
        setMitigationText("");
        mitigations.reload();
        risk.reload();
      },
      onError: onConflict,
    }
  );

  const patchMitigation = useExecutiveMutation(
    (row: ExecutiveRiskMitigation, status: MitigationStatus) =>
      client.executive.risks.updateMitigation(riskId, row.id, { status }, row.row_version),
    {
      onSuccess: () => {
        mitigations.reload();
        risk.reload();
      },
      onError: onConflict,
    }
  );

  const removeMitigation = useExecutiveMutation(
    (row: ExecutiveRiskMitigation) =>
      client.executive.risks.removeMitigation(riskId, row.id),
    {
      onSuccess: () => {
        mitigations.reload();
        risk.reload();
      },
      onError: onConflict,
    }
  );

  const current = risk.data;
  const allowed: readonly RiskStatus[] =
    current === null ? [] : (RISK_TRANSITIONS[current.status] ?? []);
  const needsReason = target !== "" && reasonRequired(target);
  const canSubmitTransition =
    current !== null && target !== "" && (!needsReason || reason.trim() !== "");

  const scoreText = (probabilityValue: number, impactValue: number): string =>
    `${t(`${EXECUTIVE_NAMESPACES.riskLikelihood}.${likelihoodCode(probabilityValue)}`)} · ${t(
      `${EXECUTIVE_NAMESPACES.riskImpact}.${impactCode(impactValue)}`
    )}`;

  const mitigationColumns: ExecutiveColumn<ExecutiveRiskMitigation>[] = [
    { key: "action", header: t("executive.risks.mitigationAction"), render: (row) => row.action },
    {
      key: "status",
      header: t("executive.risks.status"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.status}
          namespace={EXECUTIVE_NAMESPACES.mitigationStatus}
          toneMap={MITIGATION_STATUS_TONES}
        />
      ),
    },
    {
      key: "progress",
      header: t("executive.risks.mitigationProgress"),
      numeric: true,
      render: (row) => countText(locale, row.progress_percent),
    },
    {
      key: "due",
      header: t("executive.risks.dueDate"),
      hideOnMobile: true,
      render: (row) => dateText(locale, row.due_date),
    },
    {
      key: "actions",
      header: t("executive.risks.mitigationDelete"),
      render: (row) =>
        canManage ? (
          <span className="row" style={{ gap: 8 }}>
            <select
              aria-label={`${t("executive.risks.status")}: ${row.action}`}
              value={row.status}
              disabled={patchMitigation.loading}
              onChange={(event) =>
                void patchMitigation.mutate(row, event.target.value as MitigationStatus)
              }
              style={{ maxWidth: 180 }}
            >
              {MITIGATION_STATUSES.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.mitigationStatus}.${code}`)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="bhx-focusable"
              disabled={removeMitigation.loading}
              onClick={() => void removeMitigation.mutate(row)}
            >
              {t("executive.risks.mitigationDelete")}
            </button>
          </span>
        ) : null,
    },
  ];

  const assessmentColumns: ExecutiveColumn<ExecutiveRiskAssessment>[] = [
    {
      key: "assessed_at",
      header: t("executive.risks.reviewedAt"),
      render: (row) => dateText(locale, row.assessed_at),
    },
    {
      key: "score",
      header: t("executive.risks.newScore"),
      render: (row) => scoreText(row.probability, row.impact),
    },
    {
      key: "exposure",
      header: t("executive.risks.exposure"),
      numeric: true,
      render: (row) => countText(locale, row.exposure),
    },
    {
      key: "comment",
      header: t("executive.risks.comment"),
      hideOnMobile: true,
      render: (row) => (row.comment === "" ? EMPTY_TEXT : row.comment),
    },
  ];

  const reviewColumns: ExecutiveColumn<ExecutiveRiskReview>[] = [
    {
      key: "reviewed_at",
      header: t("executive.risks.reviewedAt"),
      render: (row) => dateText(locale, row.reviewed_at),
    },
    {
      key: "old",
      header: t("executive.risks.oldScore"),
      render: (row) => scoreText(row.old_probability, row.old_impact),
    },
    {
      key: "new",
      header: t("executive.risks.newScore"),
      render: (row) => scoreText(row.new_probability, row.new_impact),
    },
    {
      key: "comment",
      header: t("executive.risks.comment"),
      hideOnMobile: true,
      render: (row) => (row.comment === "" ? EMPTY_TEXT : row.comment),
    },
  ];

  const historyColumns: ExecutiveColumn<ExecutiveRiskStatusHistory>[] = [
    {
      key: "created_at",
      header: t("executive.risks.reviewedAt"),
      render: (row) => dateText(locale, row.created_at),
    },
    {
      key: "from",
      header: t("executive.risks.fromStatus"),
      render: (row) =>
        row.from_status === "" ? (
          EMPTY_TEXT
        ) : (
          <ExecutiveStatusBadge
            code={row.from_status}
            namespace={EXECUTIVE_NAMESPACES.riskStatus}
            toneMap={RISK_STATUS_TONES}
          />
        ),
    },
    {
      key: "to",
      header: t("executive.risks.toStatus"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.to_status}
          namespace={EXECUTIVE_NAMESPACES.riskStatus}
          toneMap={RISK_STATUS_TONES}
        />
      ),
    },
    {
      key: "reason",
      header: t("executive.risks.transitionReason"),
      hideOnMobile: true,
      render: (row) => (row.reason === "" ? EMPTY_TEXT : row.reason),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={current?.title ?? t("executive.risks.detail")}
        backHref={executiveRoutes.risks}
        backLabel={t("executive.risks.backToList")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.risks.title"), href: executiveRoutes.risks },
          { label: current?.title ?? t("executive.risks.detail") },
        ]}
        badges={
          current === null ? null : (
            <>
              <ExecutiveStatusBadge
                code={current.level}
                namespace={EXECUTIVE_NAMESPACES.riskLevel}
                toneMap={RISK_TONES}
              />
              <ExecutiveStatusBadge
                code={current.status}
                namespace={EXECUTIVE_NAMESPACES.riskStatus}
                toneMap={RISK_STATUS_TONES}
              />
            </>
          )
        }
      />

      {conflict ? (
        <div role="dialog" aria-label={t("executive.risks.conflictTitle")} style={panelStyle}>
          <p style={{ margin: 0, fontWeight: 700 }}>{t("executive.risks.conflictTitle")}</p>
          <p className="muted" style={{ margin: "6px 0 12px" }}>
            {t("executive.risks.conflictHint")}
          </p>
          <button
            type="button"
            className="bhx-focusable"
            onClick={() => {
              setConflict(false);
              risk.reload();
              mitigations.reload();
              history.reload();
            }}
          >
            {t("executive.risks.conflictReload")}
          </button>
        </div>
      ) : null}

      <ExecutiveSectionState
        loading={risk.loading}
        error={risk.error}
        errorMessage={errors.message(risk.error)}
        requestId={errors.requestId(risk.error)}
        requiredPermission={errors.requiredPermission(risk.error)}
        forbidden={errors.isForbidden(risk.error)}
        onRetry={risk.reload}
      >
        {current === null ? null : (
          <div className="stack" style={{ ...panelStyle, gap: 8 }}>
            <dl className="bhx-grid-3" style={{ margin: 0 }}>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.category")}
                </dt>
                <dd style={{ margin: 0 }}>
                  {t(`${EXECUTIVE_NAMESPACES.riskCategory}.${current.category_code}`)}
                </dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.exposure")}
                </dt>
                <dd style={{ margin: 0 }}>{countText(locale, current.exposure)}</dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.likelihood")}
                </dt>
                <dd style={{ margin: 0 }}>{scoreText(current.probability, current.impact)}</dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.source")}
                </dt>
                <dd style={{ margin: 0 }}>
                  {t(`${EXECUTIVE_NAMESPACES.riskSource}.${current.source}`)}
                </dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.visibility")}
                </dt>
                <dd style={{ margin: 0 }}>
                  {t(`${EXECUTIVE_NAMESPACES.riskVisibility}.${current.visibility}`)}
                </dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.identifiedAt")}
                </dt>
                <dd style={{ margin: 0 }}>{dateText(locale, current.identified_at)}</dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.dueDate")}
                </dt>
                <dd style={{ margin: 0 }}>{dateText(locale, current.due_date)}</dd>
              </div>
              <div>
                <dt className="muted" style={{ fontSize: 12 }}>
                  {t("executive.risks.openMitigations")}
                </dt>
                <dd style={{ margin: 0 }}>{countText(locale, current.open_mitigations)}</dd>
              </div>
            </dl>
            {current.description === "" ? null : (
              <p style={{ margin: 0 }}>{current.description}</p>
            )}
          </div>
        )}
      </ExecutiveSectionState>

      {canManage && current !== null ? (
        <form
          className="stack"
          style={{ ...panelStyle, gap: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            void assess.mutate({ probability, impact, comment });
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.assessTitle")}</h2>
          <div className="bhx-grid-3">
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.risks.likelihood")}
              </span>
              <select
                value={String(probability)}
                onChange={(event) => setProbability(Number(event.target.value))}
                style={controlStyle(false)}
              >
                {SCORES.map((score) => (
                  <option key={score} value={String(score)}>
                    {t(`${EXECUTIVE_NAMESPACES.riskLikelihood}.${likelihoodCode(score)}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.impact")}</span>
              <select
                value={String(impact)}
                onChange={(event) => setImpact(Number(event.target.value))}
                style={controlStyle(false)}
              >
                {SCORES.map((score) => (
                  <option key={score} value={String(score)}>
                    {t(`${EXECUTIVE_NAMESPACES.riskImpact}.${impactCode(score)}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="stack" style={{ gap: 4 }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.risks.assessComment")}
              </span>
              <input
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
          </div>
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <button type="submit" className="bhx-focusable" disabled={assess.loading}>
              {t("executive.risks.assessAction")}
            </button>
            <span className="muted" style={{ fontSize: 12 }}>
              {t("executive.risks.exposureServerHint")}
            </span>
            {assess.error === null ? null : (
              <span role="alert" style={{ fontSize: 13 }}>
                {errors.message(assess.error)}
              </span>
            )}
          </div>
        </form>
      ) : null}

      {canManage && current !== null ? (
        <section className="stack" style={{ ...panelStyle, gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.transitionTitle")}</h2>
          {allowed.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              {t("executive.risks.transitionEmpty")}
            </p>
          ) : (
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              {allowed.map((status) => (
                <button
                  key={status}
                  type="button"
                  className="bhx-focusable"
                  onClick={() => {
                    setTarget(status);
                    setReason("");
                  }}
                >
                  {t(`${EXECUTIVE_NAMESPACES.riskStatus}.${status}`)}
                </button>
              ))}
            </div>
          )}

          {target === "" ? null : (
            <div
              role="dialog"
              aria-label={t("executive.risks.transitionConfirm")}
              className="stack"
              style={{ gap: 8 }}
            >
              <p style={{ margin: 0 }}>
                {`${t("executive.risks.toStatus")}: ${t(
                  `${EXECUTIVE_NAMESPACES.riskStatus}.${target}`
                )}`}
              </p>
              <label className="stack" style={{ gap: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {t("executive.risks.transitionReason")}
                </span>
                <input
                  required={needsReason}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  style={controlStyle(needsReason && reason.trim() === "")}
                />
              </label>
              {needsReason ? (
                <p className="muted" style={{ margin: 0, fontSize: 12 }}>
                  {t("executive.risks.transitionReasonRequired")}
                </p>
              ) : null}
              <div className="row" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="bhx-focusable"
                  disabled={!canSubmitTransition || transition.loading}
                  onClick={() =>
                    void transition.mutate(
                      { to_status: target as RiskStatus, reason: reason.trim() },
                      current.row_version
                    )
                  }
                >
                  {t("executive.risks.transitionConfirm")}
                </button>
                <button
                  type="button"
                  className="bhx-focusable"
                  onClick={() => {
                    setTarget("");
                    setReason("");
                  }}
                >
                  {t("executive.common.action.cancel")}
                </button>
              </div>
              {transition.error === null ? null : (
                <span role="alert" style={{ fontSize: 13 }}>
                  {errors.message(transition.error)}
                </span>
              )}
            </div>
          )}
        </section>
      ) : null}

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.mitigationsTitle")}</h2>
        {canManage ? (
          <form
            className="row"
            style={{ gap: 8, alignItems: "flex-end" }}
            onSubmit={(event) => {
              event.preventDefault();
              if (mitigationText.trim() === "") return;
              void addMitigation.mutate(mitigationText.trim());
            }}
          >
            <label className="stack" style={{ gap: 4, flex: "1 1 240px" }}>
              <span style={{ fontSize: 13, fontWeight: 600 }}>
                {t("executive.risks.mitigationAction")}
              </span>
              <input
                value={mitigationText}
                onChange={(event) => setMitigationText(event.target.value)}
                style={controlStyle(false)}
              />
            </label>
            <button type="submit" className="bhx-focusable" disabled={addMitigation.loading}>
              {t("executive.risks.mitigationAdd")}
            </button>
          </form>
        ) : null}
        <ExecutiveSectionState
          loading={mitigations.loading}
          error={mitigations.error}
          errorMessage={errors.message(mitigations.error)}
          forbidden={errors.isForbidden(mitigations.error)}
          onRetry={mitigations.reload}
          empty={(mitigations.data ?? []).length === 0}
          emptyTitle={t("executive.risks.mitigationsEmpty")}
        >
          <ExecutiveTable
            caption={t("executive.risks.mitigationsTitle")}
            columns={mitigationColumns}
            rows={mitigations.data ?? []}
            rowKey={(row) => row.id}
          />
        </ExecutiveSectionState>
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.assessmentsTitle")}</h2>
        <ExecutiveSectionState
          loading={assessments.loading}
          error={assessments.error}
          errorMessage={errors.message(assessments.error)}
          forbidden={errors.isForbidden(assessments.error)}
          onRetry={assessments.reload}
          empty={(assessments.data ?? []).length === 0}
          emptyTitle={t("executive.risks.assessmentsEmpty")}
        >
          <ExecutiveTable
            caption={t("executive.risks.assessmentsTitle")}
            columns={assessmentColumns}
            rows={assessments.data ?? []}
            rowKey={(row) => row.id}
          />
        </ExecutiveSectionState>
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.reviewsTitle")}</h2>
        <ExecutiveSectionState
          loading={reviews.loading}
          error={reviews.error}
          errorMessage={errors.message(reviews.error)}
          forbidden={errors.isForbidden(reviews.error)}
          onRetry={reviews.reload}
          empty={(reviews.data ?? []).length === 0}
          emptyTitle={t("executive.risks.reviewsEmpty")}
        >
          <ExecutiveTable
            caption={t("executive.risks.reviewsTitle")}
            columns={reviewColumns}
            rows={reviews.data ?? []}
            rowKey={(row) => row.id}
          />
        </ExecutiveSectionState>
      </section>

      <section className="stack" style={{ ...panelStyle, gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("executive.risks.historyTitle")}</h2>
        <ExecutiveSectionState
          loading={history.loading}
          error={history.error}
          errorMessage={errors.message(history.error)}
          forbidden={errors.isForbidden(history.error)}
          onRetry={history.reload}
          empty={(history.data ?? []).length === 0}
          emptyTitle={t("executive.risks.historyEmpty")}
        >
          <ExecutiveTable
            caption={t("executive.risks.historyTitle")}
            columns={historyColumns}
            rows={history.data ?? []}
            rowKey={(row) => row.id}
          />
        </ExecutiveSectionState>
      </section>
    </div>
  );
}
