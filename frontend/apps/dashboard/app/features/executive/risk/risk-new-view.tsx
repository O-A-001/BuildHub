"use client";

// `/executive/risks/new` — формаи сабти хавфи нав (Phase 10.5).
//
// *** ДАР ФОРМА МАЙДОНИ `exposure` НЕСТ ***
// `exposure = probability × impact` ва `level` СЕРВЕРианд: serializer онҳоро
// қабул НАМЕКУНАД ва база бо `CheckConstraint` носозгориро рад мекунад.
// Гузоштани онҳо ба форма ду роҳ дошт — ё майдони «танҳо барои хондан», ки
// корбар онро таҳрирнашаванда мешуморад, ё майдони таҳриршаванда, ки
// хомӯшона гум мешавад. Ҳарду бад буданд. Ба ҷои он ПЕШНАМОИШи ҳисобшуда бо
// ҷумлаи ошкор: «Қиматро сервер ҳисоб ва тасдиқ мекунад».
//
// *** ЧАРО МАЙДОНИ ХОЛӢ УМУМАН ФИРИСТОДА НАМЕШАВАД ***
// `project`/`owner`/`portfolio` дар serializer `UUIDField` мебошанд. Сатри
// холӣ ба онҳо 400-и «Must be a valid UUID» медод — яъне хатои схема ба ҷои
// «ин майдон пур карда нашуд». Аз ин рӯ `body` танҳо аз майдонҳои ПУРшуда
// сохта мешавад.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveRisk,
  ExecutiveRiskCategory,
  ExecutiveRiskWriteBody,
  Paginated,
} from "@buildhub/types";
import { RISK_SCORE_MAX, RISK_SCORE_MIN, RISK_VISIBILITY } from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_PERMISSIONS,
  ExecutivePageHeader,
  ExecutiveSectionState,
  controlStyle,
  countText,
  executiveRoutes,
  panelStyle,
  useExecutiveError,
  useExecutiveMutation,
  useExecutiveQuery,
  withSignal,
} from "../shared";
import { impactCode, likelihoodCode, previewExposure } from "./format";

const SCORES = [1, 2, 3, 4, 5] as const;

export function ExecutiveRiskCreateView() {
  const { t, locale } = useLocale();
  const { client, hasPermission } = useAuth();
  const errors = useExecutiveError();
  const router = useRouter();

  const canManage = hasPermission(EXECUTIVE_PERMISSIONS.manageRisks);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryCode, setCategoryCode] = useState("");
  const [probability, setProbability] = useState(3);
  const [impact, setImpact] = useState(3);
  const [project, setProject] = useState("");
  const [owner, setOwner] = useState("");
  const [identifiedAt, setIdentifiedAt] = useState("");
  const [reviewDate, setReviewDate] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [visibility, setVisibility] = useState<string>(RISK_VISIBILITY[0]);

  const categories = useExecutiveQuery<Paginated<ExecutiveRiskCategory>>(
    (signal) => withSignal(signal, () => client.executive.riskCategories.list()),
    { deps: [], keepPreviousData: true }
  );

  const create = useExecutiveMutation(
    (body: ExecutiveRiskWriteBody) => client.executive.risks.create(body),
    { onSuccess: (risk: ExecutiveRisk) => router.push(executiveRoutes.risk(risk.id)) }
  );

  const fieldErrors = errors.fieldErrors(create.error);
  const exposure = previewExposure(probability, impact);

  const submit = (): void => {
    const body: ExecutiveRiskWriteBody = {
      title,
      category_code: categoryCode,
      probability,
      impact,
    };
    if (description !== "") body.description = description;
    if (project !== "") body.project = project;
    if (owner !== "") body.owner = owner;
    if (identifiedAt !== "") body.identified_at = identifiedAt;
    if (reviewDate !== "") body.review_date = reviewDate;
    if (dueDate !== "") body.due_date = dueDate;
    if (visibility !== RISK_VISIBILITY[0]) body.visibility = visibility as "restricted";
    void create.mutate(body);
  };

  if (!canManage) {
    return (
      <ExecutiveSectionState
        loading={false}
        error={new Error("forbidden")}
        forbidden
        errorMessage={t("executive.errors.permission_denied")}
        requiredPermission={EXECUTIVE_PERMISSIONS.manageRisks}
      >
        {null}
      </ExecutiveSectionState>
    );
  }

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.risks.createTitle")}
        backHref={executiveRoutes.risks}
        backLabel={t("executive.risks.backToList")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.risks.title"), href: executiveRoutes.risks },
          { label: t("executive.risks.createTitle") },
        ]}
      />

      <form
        className="stack"
        style={{ ...panelStyle, gap: 14 }}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.name")}</span>
          <input
            required
            maxLength={255}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            style={controlStyle(fieldErrors.title !== undefined)}
          />
        </label>

        <label className="stack" style={{ gap: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.description")}</span>
          <textarea
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            style={controlStyle(false)}
          />
        </label>

        <div className="bhx-grid-3">
          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.category")}</span>
            <select
              required
              value={categoryCode}
              onChange={(event) => setCategoryCode(event.target.value)}
              style={controlStyle(fieldErrors.category_code !== undefined)}
            >
              <option value="">{t("executive.risks.allCategories")}</option>
              {(categories.data?.results ?? [])
                .filter((row) => row.is_active)
                .map((row) => (
                  <option key={row.id} value={row.code}>
                    {row.name}
                  </option>
                ))}
            </select>
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.likelihood")}</span>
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
        </div>

        {/* ПЕШНАМОИШ — на майдон. Ҳеҷ гоҳ ба сервер намеравад (ниг. эзоҳи модул). */}
        <p
          className="stack"
          data-testid="executive-risk-exposure-preview"
          style={{ gap: 2, margin: 0 }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>
            {`${t("executive.risks.exposurePreview")}: ${countText(locale, exposure)}`}
          </span>
          <span className="muted" style={{ fontSize: 12 }}>
            {`${t("executive.risks.exposureHint")} · ${t("executive.risks.exposureServerHint")}`}
          </span>
        </p>

        <div className="bhx-grid-3">
          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.project")}</span>
            <input
              value={project}
              onChange={(event) => setProject(event.target.value)}
              style={controlStyle(fieldErrors.project !== undefined)}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.owner")}</span>
            <input
              value={owner}
              onChange={(event) => setOwner(event.target.value)}
              style={controlStyle(fieldErrors.owner !== undefined)}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {t("executive.risks.visibility")}
            </span>
            <select
              value={visibility}
              onChange={(event) => setVisibility(event.target.value)}
              style={controlStyle(false)}
            >
              {RISK_VISIBILITY.map((code) => (
                <option key={code} value={code}>
                  {t(`${EXECUTIVE_NAMESPACES.riskVisibility}.${code}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="bhx-grid-3">
          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {t("executive.risks.identifiedAt")}
            </span>
            <input
              type="date"
              value={identifiedAt}
              onChange={(event) => setIdentifiedAt(event.target.value)}
              style={controlStyle(false)}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {t("executive.risks.reviewDate")}
            </span>
            <input
              type="date"
              value={reviewDate}
              onChange={(event) => setReviewDate(event.target.value)}
              style={controlStyle(false)}
            />
          </label>

          <label className="stack" style={{ gap: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t("executive.risks.dueDate")}</span>
            <input
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              style={controlStyle(false)}
            />
          </label>
        </div>

        <div className="row" style={{ gap: 8, alignItems: "center" }}>
          <button type="submit" className="bh-btn" data-variant="primary" disabled={create.loading}>
            {t("executive.common.action.save")}
          </button>
          <Link href={executiveRoutes.risks} className="bhx-focusable">
            {t("executive.common.action.cancel")}
          </Link>
          {create.error === null ? null : (
            <span role="alert" style={{ fontSize: 13 }}>
              {errors.message(create.error)}
            </span>
          )}
        </div>

        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {`${t("executive.risks.likelihood")} ${RISK_SCORE_MIN}–${RISK_SCORE_MAX} · ${t(
            "executive.risks.impact"
          )} ${RISK_SCORE_MIN}–${RISK_SCORE_MAX}`}
        </p>
      </form>
    </div>
  );
}
