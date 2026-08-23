"use client";

// Кирпичҳои такроршавандаи бахши «Ҳуҷҷатҳо ва таҳлил».
//
// Ҳама чизи ин ҷо ПРЕЗЕНТАТСИОНӢ аст: маълумот ҳамчун prop меояд, ҳеҷ дархост
// ва ҳеҷ санҷиши иҷозат нест. Ҳамон сарҳади `features/construction/shared`.
//
// Компонентҳои умумӣ (сарлавҳа, филтр, диалог, нишона, лента) аз қабати
// муштарак гирифта мешаванд ва ин ҷо ТАКРОР намешаванд — ин ҷо танҳо он чизе
// ҳаст, ки маҳз ба ҳуҷҷат ва таҳлир тааллуқ дорад.

import type { CSSProperties, ReactNode } from "react";
import { formatDate, formatDateTime } from "@buildhub/i18n";
import { bhFont, numericStyle } from "@buildhub/ui";
import { useLocale } from "../../../../locale";
import {
  ConstructionEmptyState,
  ConstructionErrorState,
  ConstructionField,
  ConstructionLoadingState,
  constructionColors,
  controlStyle,
  panelStyle,
  useConstructionSharedStyles,
} from "../../shared";
import { useDocsText } from "../messages";
import { metricDisplayValue, type MetricGroup, type MetricRow } from "../analyticsMetrics";

// =============================================================================
// Ҷадвали ҷавобгӯ
// =============================================================================
export interface DocsColumn<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  /** Дар экрани хурд сутун пинҳон мешавад (маълумоти дуюмдараҷа). */
  hideOnMobile?: boolean;
}

export interface DocsTableProps<T> {
  caption: string;
  columns: ReadonlyArray<DocsColumn<T>>;
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** Услуби сатр (масалан хира кардани сатри бойгонишуда). */
  rowStyle?: (row: T) => CSSProperties | undefined;
}

/**
 * Ҷадвале, ки дар телефон ба кортҳо табдил меёбад.
 *
 * Табдил дар CSS-и муштарак (`.bhc-table` дар `@media (max-width: 720px)`)
 * аст: `thead` пинҳон мешавад ва ҳар катак номи худро аз `.bhc-cell-label`
 * мегирад. Барои ҳамин ҳар `<td>` номи сутунро ТАКРОР мекунад — бе он корбари
 * телефон сутуни бе ном медид.
 *
 * `<caption>` ҳамеша ҳаст (визуалӣ пинҳон нест — он матни кӯтоҳи фаҳмо аст):
 * screen reader бе он намедонист, ки ин ҷадвал дар бораи чист.
 */
export function DocsTable<T>({ caption, columns, rows, rowKey, rowStyle }: DocsTableProps<T>) {
  useConstructionSharedStyles();
  return (
    <div className="bhc-table-wrap">
      <table className="bhc-table">
        <caption
          style={{
            textAlign: "left",
            fontSize: 12,
            color: constructionColors.textMuted,
            padding: "10px 12px",
          }}
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} scope="col">
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} style={rowStyle?.(row)}>
              {columns.map((column) => (
                <td
                  key={column.key}
                  // `moduleCss` сутунро дар экрани танг бо `"1"` пинҳон мекунад.
                  data-hide-mobile={column.hideOnMobile ? "1" : undefined}
                >
                  <span className="bhc-cell-label">{column.header}</span>
                  <span style={{ minWidth: 0 }}>{column.render(row)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// =============================================================================
// Ҳолати ягонаи бор/хато/холӣ
// =============================================================================
export interface DocsAsyncStateProps {
  loading: boolean;
  error: unknown;
  empty: boolean;
  /** Паёми АЛЛАКАЙ маҳаллисозишуда (аз `useConstructionError().message`). */
  errorMessage: string;
  requestId?: string;
  requiredPermission?: string;
  forbidden?: boolean;
  notFound?: boolean;
  businessRule?: boolean;
  onRetry?: () => void;
  /** Филтр гузошта шудааст -> «натиҷа нест», вагарна «ҳанӯз чизе нест». */
  filtered?: boolean;
  emptyAction?: ReactNode;
  children: ReactNode;
}

/**
 * ПАНҶ ҳолати ҳатмии ҳар саҳифа дар як ҷо.
 *
 * ЧАРО як компонент: талабот мегӯяд «loading/error/empty/forbidden/not-found»
 * дар ҲАР саҳифа. Агар ҳар саҳифа онҳоро худаш менавишт, як саҳифа дер ё зуд
 * яке аз онҳоро фаромӯш мекард ва маҳз он ҷо корбар экрани сафед медид.
 */
export function DocsAsyncState({
  loading,
  error,
  empty,
  errorMessage,
  requestId,
  requiredPermission,
  forbidden = false,
  notFound = false,
  businessRule = false,
  onRetry,
  filtered = false,
  emptyAction,
  children,
}: DocsAsyncStateProps) {
  if (error !== null && error !== undefined) {
    const variant = forbidden
      ? "forbidden"
      : notFound
        ? "notFound"
        : businessRule
          ? "businessRule"
          : "error";
    return (
      <ConstructionErrorState
        variant={variant}
        message={errorMessage}
        requestId={requestId ?? null}
        requiredPermission={requiredPermission ?? null}
        onRetry={onRetry}
      />
    );
  }

  // Тартиб МУҲИМ аст: ҳангоми боркунии саҳифаи дуюм рӯйхат холӣ НЕСТ
  // (`keepPreviousData`), бинобар ин скелет танҳо вақте меояд, ки чизе нест.
  if (loading && empty) return <ConstructionLoadingState rows={4} />;

  if (empty) {
    return (
      <ConstructionEmptyState variant={filtered ? "noResults" : "empty"} action={emptyAction} />
    );
  }

  return <>{children}</>;
}

// =============================================================================
// Интихоби лоиҳа
// =============================================================================
export interface ProjectOption {
  id: string;
  name: string;
  code: string;
}

export interface ProjectSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly ProjectOption[];
  /** Рӯйхат бор нашуд (аксаран 403 барои `projects.view`). */
  loadFailed?: boolean;
  loading?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: string | undefined;
  label?: string;
}

/**
 * Интихоби лоиҳа бо роҳи ЗАХИРАВИИ дастӣ.
 *
 * *** ЧАРО МАЙДОНИ ДАСТӢ ЛОЗИМ АСТ ***
 * Рӯйхати лоиҳаҳо иҷозати ҷудогона (`projects.view`) мехоҳад. Назоратчии
 * ҳуҷҷат метавонад `construction.view`-ро дошта бошад ва `projects.view`-ро не
 * — он гоҳ `<select>` ХОЛӢ мемонад ва саҳифа умуман истифоданашаванда мешавад.
 * Дар ҳамон ҳолат майдони матнӣ бо UUID кор мекунад: сервер онро ба ҳар ҳол
 * месанҷад.
 */
export function ProjectSelect({
  id,
  value,
  onChange,
  options,
  loadFailed = false,
  loading = false,
  disabled = false,
  required = false,
  error,
  label,
}: ProjectSelectProps) {
  const { t } = useLocale();
  const text = label ?? t("construction.common.project");

  if (loadFailed || (options.length === 0 && !loading)) {
    return (
      <ConstructionField
        label={text}
        htmlFor={id}
        hint={t("construction.common.selectProject")}
        error={error}
        required={required}
      >
        {({ describedBy, invalid }) => (
          <input
            id={id}
            type="text"
            inputMode="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            disabled={disabled}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            style={controlStyle(invalid)}
          />
        )}
      </ConstructionField>
    );
  }

  return (
    <ConstructionField label={text} htmlFor={id} error={error} required={required}>
      {({ describedBy, invalid }) => (
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled || loading}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          style={controlStyle(invalid)}
        >
          <option value="">{required ? t("construction.common.select") : t("construction.common.all")}</option>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.code === "" ? option.name : `${option.code} — ${option.name}`}
            </option>
          ))}
        </select>
      )}
    </ConstructionField>
  );
}

// =============================================================================
// Интихоби аз рӯйхати рамзҳо (ҳолат, навъ, фан…)
// =============================================================================
export interface CodeSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  codes: readonly string[];
  /** `construction.documentStatus` ва ғ. — калид ҳамвор аст. */
  namespace: string;
  allLabel?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string | undefined;
}

export function CodeSelect({
  id,
  label,
  value,
  onChange,
  codes,
  namespace,
  allLabel,
  disabled = false,
  required = false,
  error,
}: CodeSelectProps) {
  const { t } = useLocale();
  return (
    <ConstructionField label={label} htmlFor={id} error={error} required={required}>
      {({ describedBy, invalid }) => (
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={invalid || undefined}
          style={controlStyle(invalid)}
        >
          <option value="">{allLabel ?? t("construction.common.all")}</option>
          {codes.map((code) => (
            <option key={code} value={code}>
              {t(`${namespace}.${code}`)}
            </option>
          ))}
        </select>
      )}
    </ConstructionField>
  );
}

// =============================================================================
// Метрикаҳо
// =============================================================================
/**
 * Воҳиди намоиш аз рӯи `kind`.
 *
 * Воҳид ба сатри ҶУДО меравад ва ба худи рақам намечаспад: дар CSV рақам бояд
 * РАҚАМ монад, вагарна Excel сутунро ҳамчун матн мехонад ва ҷамъбаст ғайриимкон
 * мешавад.
 *
 * `percent` ва `ratio` ҳамон воҳиди `%`-ро мегиранд — фарқи онҳо дар МИҚЁС аст,
 * на дар воҳид, ва он дар `metricDisplayValue` ҳал мешавад.
 */
export function metricUnitKey(kind: MetricRow["kind"]): string | null {
  if (kind === "percent" || kind === "ratio") return "construction.analytics.unit.percent";
  if (kind === "days") return "construction.analytics.unit.days";
  if (kind === "hours") return "construction.analytics.unit.hours";
  return null;
}

export function MetricList({ rows }: { rows: readonly MetricRow[] }) {
  const dt = useDocsText();
  return (
    <dl
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
        gap: 12,
        margin: 0,
      }}
    >
      {rows.map((row) => {
        const unitKey = metricUnitKey(row.kind);
        // Рақами намоиш аз МАНБАЪ меояд, на аз ин ҷо: ин компонент муштарак аст
        // ва мантиқи миқёсро бояд ба ҳар истеъмолкунанда такрор накунад.
        const shown = metricDisplayValue(row);
        return (
          // Карти KPI: тасмаи аксент дар чап, тамғаи uppercase, рақами 28px tabular.
          <div
            key={row.key}
            style={{
              ...panelStyle,
              padding: "14px 16px",
              borderLeft: `3px solid ${constructionColors.accent}`,
              display: "grid",
              gap: 6,
              minWidth: 0,
            }}
          >
            <dt
              style={{
                fontSize: 12,
                fontWeight: 600,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
                color: constructionColors.textMuted,
                overflowWrap: "anywhere",
              }}
            >
              {dt(row.labelKey)}
            </dt>
            <dd
              style={{
                ...numericStyle,
                margin: 0,
                fontSize: bhFont.size.kpi,
                lineHeight: 1.1,
                fontWeight: 700,
                letterSpacing: "-0.02em",
                color: constructionColors.text,
                overflowWrap: "anywhere",
              }}
            >
              {shown === null ? (
                // «Миёна бе сатр» -> ҳисоб маъно надорад. `0` дурӯғ мебуд.
                <span style={{ fontSize: 13, fontWeight: 400, color: constructionColors.textMuted }}>
                  {dt("construction.analytics.dashboard.noValue")}
                </span>
              ) : (
                <>
                  {shown}
                  {unitKey ? (
                    <span style={{ fontSize: 13, fontWeight: 500, color: constructionColors.textMuted }}>
                      {" "}
                      {dt(unitKey)}
                    </span>
                  ) : null}
                </>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export function MetricGroups({ groups }: { groups: readonly MetricGroup[] }) {
  const dt = useDocsText();
  return (
    <div className="stack" style={{ gap: 20 }}>
      {groups.map((group) => (
        <section key={group.key} aria-label={dt(group.labelKey)} className="stack" style={{ gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{dt(group.labelKey)}</h3>
          <MetricList rows={group.rows} />
        </section>
      ))}
    </div>
  );
}

// =============================================================================
// Санаҳо
// =============================================================================
/** Сана ё `—`; ҳамеша дар `<time>`, то мошинхонӣ имконпазир бошад. */
export function DocsDate({ value }: { value: string | null | undefined }) {
  const { locale, t } = useLocale();
  if (!value) return <span className="muted">{t("construction.common.noDate")}</span>;
  return <time dateTime={value}>{formatDate(locale, value)}</time>;
}

export function DocsDateTime({ value }: { value: string | null | undefined }) {
  const { locale, t } = useLocale();
  if (!value) return <span className="muted">{t("construction.common.never")}</span>;
  return <time dateTime={value}>{formatDateTime(locale, value)}</time>;
}
