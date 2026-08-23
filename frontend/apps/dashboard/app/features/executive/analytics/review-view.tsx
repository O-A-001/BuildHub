"use client";

// `/executive/review` — бастаи баррасии ҳафтагӣ (§84).
//
// *** ЧОП ДАР БРАУЗЕР, НА PDF ***
// Дар лоиҳа инфрасохтори PDF нест ва ин қарори ошкори Phase 9 буд. Ҷавоб
// JSON-и СОХТОРӢ аст ва ин саҳифа онро бо `@media print` худаш чоп мекунад:
// браузер ҳамон шрифтҳои кириллӣ/тоҷикиро мебинад, ки корбар аллакай дорад.
//
// *** ТАРТИБ АЗ ҶАВОБ МЕОЯД, НА АЗ КОД ***
// `sections_order` қарордоди оммавист. Такрори он дар рӯйхати собити UI
// маънои онро дошт, ки рӯзе backend бахшро мекӯчонад ва ҳуҷҷати чопӣ бо
// тартиби дигар мебарояд.
//
// *** БАХШИ `null` ҶОИ ХУДРО НИГОҲ МЕДОРАД ***
// Калид ҳамеша ҳаст. `null` = «шумо инро намебинед» ва он бо «маълумот нест»
// ҳеҷ гоҳ омехта намешавад.

import { useCallback, useMemo } from "react";
import type {
  ExecutiveReview,
  ExecutiveReviewProjectHealth,
  ExecutiveReviewRisk,
  ExecutiveReviewSummaryItem,
} from "@buildhub/types";
import { useAuth } from "@buildhub/auth";
import { formatDateTime, type Locale } from "@buildhub/i18n";
import { IconPrint } from "@buildhub/ui";
import { useLocale } from "../../../locale";
import {
  ALERT_SEVERITY_TONES,
  EXECUTIVE_NAMESPACES,
  EXECUTIVE_TONES,
  ExecutiveGuard,
  ExecutivePageHeader,
  ExecutiveSectionState,
  ExecutiveStatusBadge,
  ExecutiveTable,
  HEALTH_TONES,
  dateText,
  executiveColors,
  panelStyle,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
  type ExecutiveColumn,
} from "../shared";
import {
  ActionRequiredPanel,
  ExecutiveFiltersBar,
  ExecutiveSubnav,
  useExecutiveFilters,
} from "../overview";
import { sectionCountText } from "./format";

/** Стили чоп — ЯК ҷои эълон, то ҳеҷ саҳифа онро фаромӯш накунад. */
const PRINT_CSS = `
@media print {
  nav, .bhx-tabs, [data-testid="executive-search"], [data-no-print] { display: none !important; }
  [data-review-section] { break-inside: avoid; page-break-inside: avoid; }
  body { background: ${executiveColors.surface}; }
}
`;

function ReviewContent() {
  const { t, locale } = useLocale();
  const { client } = useAuth();
  const errors = useExecutiveError();

  const { filters, setFilters, params, key } = useExecutiveFilters();

  const query = useExecutiveQuery<ExecutiveReview>(
    (signal) => withSignal(signal, () => client.executive.reports.review(params)),
    { deps: [key], keepPreviousData: true }
  );

  // `window.print()` ягона роҳи чоп аст ва он ҳеҷ дархост намефиристад.
  const print = useCallback(() => {
    if (typeof window !== "undefined") window.print();
  }, []);

  return (
    <div className="stack" style={{ gap: 20 }}>
      <style>{PRINT_CSS}</style>

      <ExecutiveSubnav />

      <ExecutivePageHeader
        title={t("executive.review.title")}
        subtitle={t("executive.review.subtitle")}
        actions={
          <button type="button" className="bh-btn" data-variant="secondary" data-no-print onClick={print}>
          <IconPrint size={16} />
            {t("executive.review.print")}
          </button>
        }
        meta={<span>{t("executive.review.printHint")}</span>}
      />

      <div data-no-print>
        <ExecutiveFiltersBar filters={filters} onChange={setFilters} disabled={query.loading} />
      </div>

      <ExecutiveSectionState
        loading={query.loading && query.data === null}
        error={query.error}
        errorMessage={errors.message(query.error)}
        requestId={errors.requestId(query.error)}
        requiredPermission={errors.requiredPermission(query.error)}
        forbidden={errors.isForbidden(query.error)}
        onRetry={query.reload}
        loadingRows={8}
      >
        {query.data === null ? null : <ReviewPack review={query.data} locale={locale} />}
      </ExecutiveSectionState>
    </div>
  );
}

function ReviewPack({
  review,
  locale,
}: {
  review: ExecutiveReview;
  locale: Locale;
}) {
  const { t } = useLocale();

  return (
    <div className="stack" style={{ gap: 16 }}>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {`${t("executive.review.generatedAt")}: ${formatDateTime(locale, review.generated_at)} · ${t("executive.review.period")}: ${dateText(locale, review.period.date_from)} – ${dateText(
          locale,
          review.period.date_to
        )}`}
      </p>

      <SummaryBlock summary={review.summary} inputs={review.summary_inputs} />

      {/* Тартиб ҲАМЕША аз `sections_order` меояд (§84). */}
      {review.sections_order.map((code) => (
        <ReviewSection key={code} code={code} review={review} />
      ))}
    </div>
  );
}

function SummaryBlock({
  summary,
  inputs,
}: {
  summary: ExecutiveReviewSummaryItem[];
  inputs: ExecutiveReview["summary_inputs"];
}) {
  const { t, locale } = useLocale();

  const inputRows = useMemo(
    () => Object.entries(inputs).map(([code, value]) => ({ code, value })),
    [inputs]
  );

  const inputColumns = useMemo<ExecutiveColumn<{ code: string; value: number }>[]>(
    () => [
      {
        key: "code",
        header: t("executive.review.inputName"),
        render: (row) => <code style={{ fontSize: 12 }}>{row.code}</code>,
      },
      {
        key: "value",
        header: t("executive.review.summaryValue"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.value),
      },
    ],
    [locale, t]
  );

  return (
    <section
      className="stack"
      data-review-section="summary"
      style={{ ...panelStyle, gap: 10, padding: 16 }}
    >
      <h2 style={{ margin: 0 }}>{t("executive.review.summary")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.review.summaryHint")}
      </p>

      {summary.length === 0 ? (
        <>
          <p style={{ margin: 0, fontWeight: 600 }}>{t("executive.review.summaryEmpty")}</p>
          <p className="muted" style={{ margin: 0, fontSize: 12 }}>
            {t("executive.review.summaryEmptyHint")}
          </p>
        </>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
          {summary.map((item) => {
            const tone = EXECUTIVE_TONES[ALERT_SEVERITY_TONES[item.severity] ?? "neutral"];
            return (
              <li
                key={item.code}
                data-summary-code={item.code}
                className="stack"
                style={{
                  gap: 4,
                  padding: "8px 10px",
                  borderRadius: 8,
                  border: `1px solid ${tone.border}`,
                  background: tone.background,
                }}
              >
                <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <ExecutiveStatusBadge
                    code={item.severity}
                    namespace={EXECUTIVE_NAMESPACES.alertSeverity}
                    toneMap={ALERT_SEVERITY_TONES}
                  />
                  <span style={{ fontSize: 12, color: executiveColors.textMuted }}>
                    {`${t("executive.review.summaryValue")}: ${sectionCountText(
                      locale,
                      item.value
                    )} · ${t("executive.review.summaryThreshold")}: ${sectionCountText(
                      locale,
                      item.threshold
                    )}`}
                  </span>
                </div>
                <span style={{ fontSize: 13 }}>{t(item.reason_key)}</span>
              </li>
            );
          })}
        </ul>
      )}

      <ExecutiveTable<{ code: string; value: number }>
        columns={inputColumns}
        rows={inputRows}
        rowKey={(row) => row.code}
        caption={t("executive.review.summaryInputsCaption")}
      />
    </section>
  );
}

// =============================================================================
// Бахшҳо
// =============================================================================

function ReviewSection({
  code,
  review,
}: {
  code: ExecutiveReview["sections_order"][number];
  review: ExecutiveReview;
}) {
  const { t } = useLocale();
  const sections = review.sections;

  const body = (() => {
    if (code === "overview") return <OverviewSection overview={sections.overview} />;
    if (code === "portfolio_health") {
      return <PortfolioHealthSection projects={sections.portfolio_health.projects} />;
    }
    if (code === "risks_and_actions") {
      return (
        <RisksAndActionsSection
          risks={sections.risks_and_actions.risks}
          actions={sections.risks_and_actions.action_required}
        />
      );
    }
    // Ҳафт бахши ба иҷозат вобаста: `null` = дастрасӣ нест (§84).
    const value = sections[code];
    if (value === null || value === undefined) return <NoAccess />;
    return <SectionSummaryList code={code} />;
  })();

  return (
    <section
      data-review-section={code}
      className="stack"
      style={{ ...panelStyle, gap: 10, padding: 16 }}
    >
      <h2 style={{ margin: 0 }}>{t(`executive.review.section.${code}`)}</h2>
      {body}
    </section>
  );
}

function NoAccess() {
  const { t } = useLocale();
  return (
    <div className="stack" data-no-access="1" style={{ gap: 4 }}>
      <p style={{ margin: 0, fontWeight: 600, color: executiveColors.textMuted }}>
        {t("executive.review.noAccess")}
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.review.noAccessHint")}
      </p>
    </div>
  );
}

/**
 * Бахши ба иҷозат вобаста бо ДАСТРАСӢ.
 *
 * Мазмуни пурраи ҳар бахш саҳифаи ХУДРО дорад (`/executive/finance` ва ғ.);
 * ин ҷо танҳо истинод ва тасдиқи дастрасӣ мемонад — такрори ҳашт саҳифа дар
 * як ҳуҷҷати чопӣ онро хондананашаванда мекард.
 */
function SectionSummaryList({ code }: { code: string }) {
  const { t } = useLocale();
  return (
    <p style={{ margin: 0, fontSize: 13 }} data-section-available={code}>
      {t(`executive.review.section.${code}`)}
    </p>
  );
}

function OverviewSection({ overview }: { overview: ExecutiveReview["sections"]["overview"] }) {
  const { t, locale } = useLocale();
  const rows = useMemo(
    () => Object.entries(overview.health).map(([status, count]) => ({ status, count })),
    [overview.health]
  );

  const columns = useMemo<ExecutiveColumn<{ status: string; count: number }>[]>(
    () => [
      {
        key: "status",
        header: t("executive.common.field.status"),
        render: (row) => (
          <ExecutiveStatusBadge
            code={row.status}
            namespace={EXECUTIVE_NAMESPACES.healthStatus}
            toneMap={HEALTH_TONES}
          />
        ),
      },
      {
        key: "count",
        header: t("executive.review.projects"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.count),
      },
    ],
    [locale, t]
  );

  return (
    <div className="stack" style={{ gap: 8 }}>
      <p style={{ margin: 0, fontSize: 13 }}>
        {`${t("executive.review.projects")}: ${sectionCountText(locale, overview.projects)}`}
      </p>
      <ExecutiveTable<{ status: string; count: number }>
        columns={columns}
        rows={rows}
        rowKey={(row) => row.status}
        caption={t("executive.review.healthCaption")}
      />
    </div>
  );
}

function PortfolioHealthSection({ projects }: { projects: ExecutiveReviewProjectHealth[] }) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveReviewProjectHealth>[]>(
    () => [
      {
        key: "project",
        header: t("executive.sections.project"),
        render: (row) => `${row.project_code} · ${row.project_name}`,
      },
      {
        key: "health",
        header: t("executive.common.field.status"),
        render: (row) => (
          <ExecutiveStatusBadge
            code={row.health.status}
            namespace={EXECUTIVE_NAMESPACES.healthStatus}
            toneMap={HEALTH_TONES}
          />
        ),
      },
      {
        key: "score",
        header: t("executive.review.score"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.health.score),
      },
      {
        key: "blocking",
        header: t("executive.review.blockingDimensions"),
        hideOnMobile: true,
        render: (row) =>
          row.health.blocking_dimensions
            .map((dimension) => t(`${EXECUTIVE_NAMESPACES.healthMetric}.${dimension}`))
            .join(", "),
      },
    ],
    [locale, t]
  );

  return (
    <ExecutiveTable<ExecutiveReviewProjectHealth>
      columns={columns}
      rows={projects}
      rowKey={(row) => row.project_id}
      caption={t("executive.review.healthCaption")}
    />
  );
}

function RisksAndActionsSection({
  risks,
  actions,
}: {
  risks: ExecutiveReviewRisk[];
  actions: ExecutiveReview["sections"]["risks_and_actions"]["action_required"];
}) {
  const { t, locale } = useLocale();

  const columns = useMemo<ExecutiveColumn<ExecutiveReviewRisk>[]>(
    () => [
      {
        key: "title",
        header: t("executive.review.riskTitle"),
        render: (row) => row.title,
      },
      {
        key: "project",
        header: t("executive.sections.project"),
        render: (row) =>
          row.project_code === "" ? t("executive.review.companyRisk") : row.project_code,
      },
      {
        key: "level",
        header: t("executive.risks.level"),
        render: (row) => (
          <ExecutiveStatusBadge code={row.level} namespace={EXECUTIVE_NAMESPACES.riskLevel} />
        ),
      },
      {
        key: "exposure",
        header: t("executive.review.riskExposure"),
        numeric: true,
        render: (row) => sectionCountText(locale, row.exposure),
      },
      {
        key: "due",
        header: t("executive.review.riskDueDate"),
        hideOnMobile: true,
        render: (row) => dateText(locale, row.due_date),
      },
    ],
    [locale, t]
  );

  return (
    <div className="stack" style={{ gap: 12 }}>
      <ExecutiveTable<ExecutiveReviewRisk>
        columns={columns}
        rows={risks}
        rowKey={(row) => `${row.project_code}-${row.title}`}
        caption={t("executive.review.risksCaption")}
      />
      <p className="muted" style={{ margin: 0, fontSize: 12 }}>
        {t("executive.review.risksLimited")}
      </p>

      <h3 style={{ margin: 0 }}>{t("executive.review.actionRequired")}</h3>
      <ActionRequiredPanel items={actions} />
    </div>
  );
}

/** Гейти саҳифа `executive.view` — ҳар бахши дохилӣ дарвозаи ХУДРО дорад. */
export function ExecutiveReviewView() {
  return (
    <ExecutiveGuard>
      <ReviewContent />
    </ExecutiveGuard>
  );
}
