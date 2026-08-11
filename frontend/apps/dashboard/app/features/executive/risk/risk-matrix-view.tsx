"use client";

// `/executive/risk-matrix` — матритсаи хавфи 5×5 (§58, §124, §126).
//
// *** ҶАДВАЛ ҲАМСОЯИ ҲАТМИИ МАТРИТСА АСТ (§124, §126) ***
// Матритса grid-и тугмаҳост: он бо клавиатура кор мекунад ва ҳар ҳуҷайра
// `aria-label`-и пурра дорад — вале мавқеи ҳуҷайра ва ранги он ҳамоно
// маълумоти ФАЗОӢ мебошанд. `ChartWithTable` ҷадвали 25-сатриро ҲАМЕША дар
// DOM нигоҳ медорад, ва «фаромӯш кардани ҷадвал» ғайриимкон мешавад.
//
// *** ЧАРО ҲУҶАЙРА ФИЛТРРО ДАР URL МЕГУЗОРАД ***
// Клик рӯйхати зериро иваз мекунад. Агар интихоб танҳо дар `useState` мемонд,
// роҳбар суроғаро ба ҳамкор мефиристод ва он матритсаи ФИЛТРНАШУДАро мебинад.
//
// *** ЧАРО РӮЙХАТИ ЗЕР АЗ ҲАМОН ДАРХОСТИ ФЕҲРИСТ МЕОЯД ***
// Ҳуҷайра `risk_ids` дорад, вале endpoint-и «хавфҳо аз рӯи рӯйхати ID» вуҷуд
// надорад ва сохтани он барои як экран қарордоди навро талаб мекард. Ба ҷои
// он ҳамон `risks/`-и оддӣ бо ҳамон филтрҳо бор мешавад ва сатрҳо аз рӯи
// `probability`/`impact` ҷудо мешаванд. ШУМОРА ҳамеша аз СЕРВЕР аст
// (`cell.count`) — рӯйхат танҳо намоиш аст ва ҳеҷ рақами роҳбарӣ аз он сохта
// намешавад.

import Link from "next/link";
import { useMemo } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveRisk,
  ExecutiveRiskCategory,
  ExecutiveRiskMatrix,
  ExecutiveRiskMatrixCell,
  Paginated,
} from "@buildhub/types";
import { OPEN_RISK_STATUSES, RISK_LEVELS } from "@buildhub/types";
import { useLocale } from "../../../locale";
import { useQueryState } from "../../../components/unit/useQueryState";
import {
  ChartWithTable,
  EXECUTIVE_NAMESPACES,
  ExecutiveFilterBar,
  ExecutiveFilterField,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  RISK_TONES,
  RiskMatrix,
  controlStyle,
  countText,
  executiveRoutes,
  panelStyle,
  toQuery,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
} from "../shared";
import { ExecutiveSubnav } from "../overview";
import { impactCode, likelihoodCode, probabilityFromCode, impactFromCode, toMatrixCells } from "./format";

/** Ҳадди сатрҳои рӯйхати зери матритса — ниг. эзоҳи модул. */
const CELL_LIST_PAGE_SIZE = 100;

const DEFAULTS = { project: "", category: "", probability: 0, impact: 0 };

export function ExecutiveRiskMatrixView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const [state, setState] = useQueryState(DEFAULTS);
  const selectedProbability = Number(state.probability) || 0;
  const selectedImpact = Number(state.impact) || 0;

  const categories = useExecutiveQuery<Paginated<ExecutiveRiskCategory>>(
    (signal) => withSignal(signal, () => client.executive.riskCategories.list()),
    { deps: [], keepPreviousData: true }
  );

  const matrix = useExecutiveQuery<ExecutiveRiskMatrix>(
    (signal) =>
      withSignal(signal, () =>
        client.executive.risks.matrix(
          toQuery({ project: state.project, category: state.category }) as {
            project?: string;
            category?: string;
          }
        )
      ),
    { deps: [state.project, state.category], keepPreviousData: true }
  );

  /** ID-и луғат аз рӯи КОД — `risks/` бо ID филтр мекунад, матритса бо код. */
  const categoryId = useMemo(() => {
    if (state.category === "") return "";
    const row = (categories.data?.results ?? []).find((item) => item.code === state.category);
    return row?.id ?? "";
  }, [categories.data, state.category]);

  const risks = useExecutiveQuery<Paginated<ExecutiveRisk>>(
    (signal) =>
      withSignal(signal, () =>
        client.executive.risks.list(
          toQuery({
            project: state.project,
            category: categoryId,
            page_size: CELL_LIST_PAGE_SIZE,
          })
        )
      ),
    { deps: [state.project, categoryId], keepPreviousData: true }
  );

  const cells = matrix.data?.cells ?? [];

  const selected =
    selectedProbability > 0 && selectedImpact > 0
      ? { likelihood: likelihoodCode(selectedProbability), impact: impactCode(selectedImpact) }
      : null;

  const cellRisks = useMemo(() => {
    if (selectedProbability === 0 || selectedImpact === 0) return [];
    return (risks.data?.results ?? []).filter(
      (row) =>
        row.probability === selectedProbability &&
        row.impact === selectedImpact &&
        (OPEN_RISK_STATUSES as readonly string[]).includes(row.status)
    );
  }, [risks.data, selectedImpact, selectedProbability]);

  const matrixColumns: ExecutiveColumn<ExecutiveRiskMatrixCell>[] = [
    {
      key: "likelihood",
      header: t("executive.risks.likelihood"),
      render: (cell) => t(`${EXECUTIVE_NAMESPACES.riskLikelihood}.${likelihoodCode(cell.probability)}`),
    },
    {
      key: "impact",
      header: t("executive.risks.impact"),
      render: (cell) => t(`${EXECUTIVE_NAMESPACES.riskImpact}.${impactCode(cell.impact)}`),
    },
    {
      key: "exposure",
      header: t("executive.risks.exposure"),
      numeric: true,
      render: (cell) => countText(locale, cell.exposure),
    },
    {
      key: "level",
      header: t("executive.risks.level"),
      render: (cell) => (
        <ExecutiveStatusBadge
          code={cell.level}
          namespace={EXECUTIVE_NAMESPACES.riskLevel}
          toneMap={RISK_TONES}
        />
      ),
    },
    {
      key: "count",
      header: t("executive.risks.matrixUnit"),
      numeric: true,
      render: (cell) => countText(locale, cell.count),
    },
  ];

  const riskColumns: ExecutiveColumn<ExecutiveRisk>[] = [
    {
      key: "title",
      header: t("executive.risks.name"),
      render: (row) => (
        <Link href={executiveRoutes.risk(row.id)} className="bhx-focusable">
          {row.title}
        </Link>
      ),
    },
    {
      key: "level",
      header: t("executive.risks.level"),
      render: (row) => (
        <ExecutiveStatusBadge
          code={row.level}
          namespace={EXECUTIVE_NAMESPACES.riskLevel}
          toneMap={RISK_TONES}
        />
      ),
    },
    {
      key: "exposure",
      header: t("executive.risks.exposure"),
      numeric: true,
      render: (row) => countText(locale, row.exposure),
    },
  ];

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutivePageHeader
        title={t("executive.risks.matrixTitle")}
        subtitle={t("executive.risks.matrixHint")}
        breadcrumbs={[
          { label: t("executive.common.moduleName"), href: executiveRoutes.overview },
          { label: t("executive.risks.title"), href: executiveRoutes.risks },
          { label: t("executive.risks.matrixTitle") },
        ]}
        actions={
          <Link href={executiveRoutes.risks} className="bhx-focusable">
            {t("executive.risks.backToList")}
          </Link>
        }
      />

      <ExecutiveSubnav />

      <ExecutiveFilterBar
        activeCount={(state.project === "" ? 0 : 1) + (state.category === "" ? 0 : 1)}
        onClear={() => setState({ project: "", category: "", probability: 0, impact: 0 })}
      >
        <ExecutiveFilterField
          label={t("executive.risks.project")}
          htmlFor="executive-matrix-project"
        >
          {() => (
            <input
              id="executive-matrix-project"
              value={state.project}
              onChange={(event) =>
                setState({ project: event.target.value, probability: 0, impact: 0 })
              }
              style={controlStyle(false)}
            />
          )}
        </ExecutiveFilterField>

        <ExecutiveFilterField
          label={t("executive.risks.category")}
          htmlFor="executive-matrix-category"
        >
          {() => (
            <select
              id="executive-matrix-category"
              value={state.category}
              onChange={(event) =>
                setState({ category: event.target.value, probability: 0, impact: 0 })
              }
              style={controlStyle(false)}
            >
              <option value="">{t("executive.risks.allCategories")}</option>
              {(categories.data?.results ?? []).map((row) => (
                <option key={row.id} value={row.code}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </ExecutiveFilterField>
      </ExecutiveFilterBar>

      <div className="stack" style={{ ...panelStyle, gap: 12 }}>
        <ExecutiveSectionState
          loading={matrix.loading}
          error={matrix.error}
          errorMessage={errors.message(matrix.error)}
          requestId={errors.requestId(matrix.error)}
          requiredPermission={errors.requiredPermission(matrix.error)}
          forbidden={errors.isForbidden(matrix.error)}
          onRetry={matrix.reload}
        >
          <ChartWithTable<ExecutiveRiskMatrixCell>
            chart={
              <RiskMatrix
                cells={toMatrixCells(cells)}
                selected={selected}
                onSelect={(likelihood, impact) =>
                  setState({
                    probability: probabilityFromCode(likelihood),
                    impact: impactFromCode(impact),
                  })
                }
              />
            }
            caption={t("executive.risks.matrixListTitle")}
            columns={matrixColumns}
            rows={cells}
            rowKey={(cell) => `${cell.probability}-${cell.impact}`}
            hint={`${t("executive.risks.matrixTotal")}: ${countText(
              locale,
              matrix.data?.total ?? 0
            )}`}
            footer={
              matrix.data === null ? null : (
                <tr>
                  <th scope="row" colSpan={4} style={{ textAlign: "left", padding: "10px 12px" }}>
                    {RISK_LEVELS.map((level) =>
                      `${t(`${EXECUTIVE_NAMESPACES.riskLevel}.${level}`)}: ${countText(
                        locale,
                        matrix.data?.levels?.[level] ?? 0
                      )}`
                    ).join(" · ")}
                  </th>
                  <td style={{ textAlign: "right", padding: "10px 12px" }}>
                    {countText(locale, matrix.data.total)}
                  </td>
                </tr>
              )
            }
          />
        </ExecutiveSectionState>
      </div>

      {selected === null ? null : (
        <section className="stack" style={{ ...panelStyle, gap: 10 }}>
          <div className="row" style={{ gap: 8, justifyContent: "space-between" }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>
              {`${t("executive.risks.matrixFiltered")}: ${t(
                `${EXECUTIVE_NAMESPACES.riskLikelihood}.${selected.likelihood}`
              )} · ${t(`${EXECUTIVE_NAMESPACES.riskImpact}.${selected.impact}`)}`}
            </h2>
            <button
              type="button"
              className="bhx-focusable"
              onClick={() => setState({ probability: 0, impact: 0 })}
            >
              {t("executive.risks.matrixClear")}
            </button>
          </div>
          <ExecutiveSectionState
            loading={risks.loading}
            error={risks.error}
            errorMessage={errors.message(risks.error)}
            forbidden={errors.isForbidden(risks.error)}
            onRetry={risks.reload}
            empty={cellRisks.length === 0}
            emptyVariant="noResults"
          >
            <ExecutiveTable
              caption={t("executive.risks.title")}
              columns={riskColumns}
              rows={cellRisks}
              rowKey={(row) => row.id}
            />
          </ExecutiveSectionState>
        </section>
      )}
    </div>
  );
}
