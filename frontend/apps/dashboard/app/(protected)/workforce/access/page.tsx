"use client";

// `/workforce/access` — арзёбии дастрасӣ ба объект (8.8, чекпост).
//
// `GET access/evaluate/?worker=&project=` — ҳарду параметр ҲАТМӢ, бинобар ин
// дархост танҳо пас аз пахши тугма бо ҳарду қимати пур меравад.
//
// *** ҲАМАИ САБАБҲО, НА ТАНҲО АВВАЛИН ***
// `blocked` рӯйхати ПУРРАи сабабҳост ва ҳамаашон нишон дода мешаванд —
// чекпост бо `allowed` ҳукм мекунад, вале корбар бояд бидонад, ки маҳз
// чиро ислоҳ кунад. Огоҳиҳо (`warnings`) роҳро НАМЕБАНДАНД.

import { useState } from "react";
import type {
  SiteAccessBlock,
  SiteAccessEvaluation,
  SiteAccessWarning,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  WORKFORCE_NAMESPACES,
  WorkforceEmptyState,
  WorkforceFilterField,
  WorkforceGuard,
  WorkforceLoadingState,
  WorkforcePageHeader,
  WorkforceErrorState,
  WorkforceStatusBadge,
  panelStyle,
  useSiteAccessEvaluation,
  useWorkforceError,
  workforceColors,
  workforceRoutes,
} from "../../../features/workforce/insights";

/** Майдонҳои иловагии сабаб (ба ҷуз code/kind) — контексти мошинӣ барои маъмур. */
function reasonDetails(entry: SiteAccessBlock | SiteAccessWarning): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(entry)) {
    if (key === "code" || key === "kind") continue;
    if (typeof value === "string" && value !== "") parts.push(`${key}: ${value}`);
    else if (typeof value === "number") parts.push(`${key}: ${value}`);
  }
  return parts.join(" · ");
}

function EvaluationResult({ evaluation }: { evaluation: SiteAccessEvaluation }) {
  const { t } = useLocale();

  return (
    <div className="stack" style={{ gap: 12, ...panelStyle }}>
      <WorkforceStatusBadge
        tone={evaluation.allowed ? "success" : "danger"}
        label={
          evaluation.allowed ? t("workforce.siteAccess.allowed") : t("workforce.siteAccess.denied")
        }
      />

      {evaluation.blocked.length > 0 ? (
        <div className="stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("workforce.siteAccess.blockedTitle")}</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {evaluation.blocked.map((block, index) => {
              const details = reasonDetails(block);
              return (
                <li key={`${block.code}-${index}`} className="stack" style={{ gap: 2 }}>
                  <WorkforceStatusBadge
                    tone="danger"
                    code={block.code}
                    namespace={WORKFORCE_NAMESPACES.accessBlock}
                  />
                  {details !== "" ? (
                    <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{details}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {evaluation.warnings.length > 0 ? (
        <div className="stack" style={{ gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>{t("workforce.siteAccess.warningsTitle")}</h2>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
            {evaluation.warnings.map((warning, index) => {
              const details = reasonDetails(warning);
              return (
                <li key={`${warning.code}-${index}`} className="stack" style={{ gap: 2 }}>
                  <WorkforceStatusBadge
                    tone="warning"
                    code={warning.code}
                    namespace={WORKFORCE_NAMESPACES.accessWarning}
                  />
                  {details !== "" ? (
                    <span style={{ fontSize: 12, color: workforceColors.textMuted }}>{details}</span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

function AccessContent() {
  const { t } = useLocale();
  const errors = useWorkforceError();

  // Қиматҳои ЧЕРНОВИК (то пахши тугма) аз қиматҳои ФИРИСТОДА ҷудоянд, то ҳар
  // ҳарфи воридшуда дархости нав наравонад.
  const [workerDraft, setWorkerDraft] = useState("");
  const [projectDraft, setProjectDraft] = useState("");
  const [submitted, setSubmitted] = useState<{ worker: string; project: string }>({
    worker: "",
    project: "",
  });

  const evaluation = useSiteAccessEvaluation(submitted.worker, submitted.project);
  const canSubmit = workerDraft.trim() !== "" && projectDraft.trim() !== "";

  return (
    <div className="stack" style={{ gap: 20 }}>
      <WorkforcePageHeader
        title={t("workforce.siteAccess.title")}
        subtitle={t("workforce.analytics.accessPrompt")}
        backHref={workforceRoutes.home}
        backLabel={t("workforce.common.moduleName")}
      />

      <form
        className="stack"
        style={{ gap: 12, ...panelStyle }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          setSubmitted({ worker: workerDraft.trim(), project: projectDraft.trim() });
        }}
      >
        <div className="bhwi-grid-3">
          <WorkforceFilterField label={t("workforce.common.field.worker")}>
            <input
              type="text"
              value={workerDraft}
              onChange={(event) => setWorkerDraft(event.target.value)}
            />
          </WorkforceFilterField>
          <WorkforceFilterField label={t("workforce.common.field.project")}>
            <input
              type="text"
              value={projectDraft}
              onChange={(event) => setProjectDraft(event.target.value)}
            />
          </WorkforceFilterField>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={!canSubmit}>
            {t("common.apply")}
          </button>
        </div>
      </form>

      {submitted.worker === "" || submitted.project === "" ? (
        <WorkforceEmptyState
          title={t("workforce.siteAccess.title")}
          hint={t("workforce.analytics.accessPrompt")}
        />
      ) : evaluation.error !== null && evaluation.error !== undefined ? (
        <WorkforceErrorState
          message={errors.message(evaluation.error)}
          requestId={errors.requestId(evaluation.error)}
          requiredPermission={errors.requiredPermission(evaluation.error)}
          variant={errors.isNotFound(evaluation.error) ? "notFound" : "error"}
          onRetry={evaluation.reload}
        />
      ) : evaluation.loading || evaluation.data === null ? (
        <WorkforceLoadingState rows={3} variant="panel" />
      ) : (
        <EvaluationResult evaluation={evaluation.data} />
      )}
    </div>
  );
}

export default function WorkforceAccessPage() {
  return (
    <WorkforceGuard>
      <AccessContent />
    </WorkforceGuard>
  );
}
