"use client";

// Хроми муштараки ҳашт бахши аналитикӣ (Phase 10.7/10.8).
//
// *** ЧАРО ЯК ПӮСТИ ЯГОНА ***
// Ҳашт саҳифа ҳамон чор чизро такрор мекунанд: subnav, сарлавҳа бо нишонаи
// «навсозии охирин», навори филтрҳо ва ҳолати боркунӣ/хато. Нусхабардории
// онҳо дар ҳашт файл маънои онро дошт, ки рӯзе яктои онҳо `LastUpdatedBadge`
// -ро гум мекунад ва роҳбар аз рӯи рақами дирӯза қарор мегирад (§98).
//
// *** ФИЛТРҲО АЗ URL МЕОЯНД (§25) ***
// `useExecutiveFilters`-и мавҷи 10.2 такрор навишта НАМЕШАВАД: истиноди
// фиристодашуда бояд ҳамон давра ва ҳамон лоиҳаро кушояд.
//
// *** РӮЙХАТИ ЛОИҲАҲО АЗ ХУДИ ҶАВОБ МЕОЯД ***
// Ҳар бахш `by_project` дорад ва он МАҲЗ он лоиҳаҳоест, ки дархосткунанда
// мебинад. Дархости ҷудогонаи `projects/` ин ҷо як пурсиши иловагӣ ва як
// манбаи дуюми ҳақиқат месохт.

import { useMemo } from "react";
import type { ReactNode } from "react";
import { useAuth } from "@buildhub/auth";
import type {
  ExecutiveAnalyticsSection,
  ExecutiveSectionEnvelope,
  ExecutiveSectionResponseMap,
  ExecutiveSectionRowIdentity,
} from "@buildhub/types";
import { useLocale } from "../../../locale";
import {
  EXECUTIVE_TONES,
  ExecutivePageHeader,
  ExecutiveSectionState,
  KPICard,
  KPIGrid,
  LastUpdatedBadge,
  executiveColors,
  panelStyle,
  useExecutiveError,
  useExecutiveQuery,
  withSignal,
  type ExecutiveTone,
} from "../shared";
import {
  ExecutiveFiltersBar,
  ExecutiveSubnav,
  useExecutiveFilters,
  type ExecutiveOption,
} from "../overview";
import { isAvailable, unavailableReasonKey } from "./format";
import type { ExecutiveSectionBlock } from "@buildhub/types";

// =============================================================================
// 1. Хониши бахш
// =============================================================================

export interface AnalyticsSectionState<TCode extends ExecutiveAnalyticsSection> {
  data: ExecutiveSectionResponseMap[TCode] | null;
  error: unknown;
  loading: boolean;
  reload: () => void;
  filters: ReturnType<typeof useExecutiveFilters>["filters"];
  setFilters: ReturnType<typeof useExecutiveFilters>["setFilters"];
}

/**
 * Як бахшро мехонад ва филтрҳои URL-ро ба он мебандад.
 *
 * `extra` барои ягона параметри иловагии домен аст (`aging_days`-и фурӯш).
 * Он ба `deps` ҳамчун САТР меравад — вагарна ҳар render объекти нав месохт
 * ва дархост беохир такрор мешуд.
 */
export function useAnalyticsSection<TCode extends ExecutiveAnalyticsSection>(
  code: TCode,
  extra?: Readonly<Record<string, number>>
): AnalyticsSectionState<TCode> {
  const { client } = useAuth();
  const { filters, setFilters, params, key } = useExecutiveFilters();

  const extraKey = JSON.stringify(extra ?? {});

  const query = useExecutiveQuery<ExecutiveSectionResponseMap[TCode]>(
    (signal) =>
      withSignal(signal, () =>
        client.executive.sections.section(code, { ...params, ...(extra ?? {}) })
      ),
    { deps: [code, key, extraKey], keepPreviousData: true }
  );

  return {
    data: query.data,
    error: query.error,
    loading: query.loading,
    reload: query.reload,
    filters,
    setFilters,
  };
}

/** Лоиҳаҳои ҷавоб ҳамчун вариантҳои филтр. */
export function projectOptions(
  rows: readonly ExecutiveSectionRowIdentity[] | undefined
): ExecutiveOption[] {
  return (rows ?? []).map((row) => ({
    value: row.project_id,
    label: row.project_name === "" ? row.project_code : `${row.project_code} · ${row.project_name}`,
  }));
}

// =============================================================================
// 2. Пӯсти саҳифа
// =============================================================================

export interface AnalyticsSectionShellProps<TCode extends ExecutiveAnalyticsSection> {
  state: AnalyticsSectionState<TCode>;
  titleKey: string;
  subtitleKey: string;
  /** Унсурҳои иловагии навори филтр (масалан назоратгари `aging_days`). */
  filterExtras?: ReactNode;
  children: (data: ExecutiveSectionResponseMap[TCode]) => ReactNode;
}

export function AnalyticsSectionShell<TCode extends ExecutiveAnalyticsSection>({
  state,
  titleKey,
  subtitleKey,
  filterExtras,
  children,
}: AnalyticsSectionShellProps<TCode>) {
  const { t } = useLocale();
  const errors = useExecutiveError();

  const { data, error, loading } = state;
  const envelope = data as ExecutiveSectionEnvelope | null;

  const options = useMemo(
    () =>
      projectOptions(
        (data as { by_project?: ExecutiveSectionRowIdentity[] } | null)?.by_project
      ),
    [data]
  );

  return (
    <div className="stack" style={{ gap: 20 }}>
      <ExecutiveSubnav />

      <ExecutivePageHeader
        title={t(titleKey)}
        subtitle={t(subtitleKey)}
        badges={
          envelope?.cached === true ? (
            <span style={{ fontSize: 12, color: executiveColors.textMuted }}>
              {t("executive.sections.fromCache")}
            </span>
          ) : null
        }
        meta={<LastUpdatedBadge at={envelope?.generated_at} />}
      />

      <ExecutiveFiltersBar
        filters={state.filters}
        onChange={state.setFilters}
        projects={options}
        disabled={loading}
      />

      {filterExtras}

      <ExecutiveSectionState
        loading={loading && data === null}
        error={error}
        errorMessage={errors.message(error)}
        requestId={errors.requestId(error)}
        requiredPermission={errors.requiredPermission(error)}
        forbidden={errors.isForbidden(error)}
        onRetry={state.reload}
        loadingRows={6}
      >
        {data === null ? null : children(data)}
      </ExecutiveSectionState>
    </div>
  );
}

// =============================================================================
// 3. Блокҳо
// =============================================================================

export interface AnalyticsBlockProps {
  title: string;
  hint?: string;
  /** Матни ҳушдор — ҳамеша НАМОЁН, на дар `title`-и tooltip. */
  notice?: string;
  actions?: ReactNode;
  children: ReactNode;
  /**
   * Шиносаи блок. `data-testid="<id>-block"` мешавад — маҳз ҳамин ба тест
   * имкон медиҳад, ки «ду блоки ҶУДО»-и §70-ро исбот кунад: ду гиреҳи
   * гуногун, ки якдигарро дар бар намегиранд.
   */
  testId?: string;
}

/**
 * Як блоки ном-доштаи бахш.
 *
 * `notice` алоҳида аз `hint` аст: `hint` шарҳ мекунад, `notice` ОГОҲ мекунад
 * (§70, §71). Ду услуби гуногун лозим аст, вагарна ҳушдори маржа дар байни
 * матни хокистарӣ гум мешуд.
 */
export function AnalyticsBlock({
  title,
  hint,
  notice,
  actions,
  children,
  testId,
}: AnalyticsBlockProps) {
  return (
    <section
      className="stack"
      data-block={testId}
      data-testid={testId === undefined ? undefined : `${testId}-block`}
      style={{ ...panelStyle, gap: 12, padding: 16 }}
    >
      <div
        className="row"
        style={{ justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}
      >
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>{title}</h2>
        {actions}
      </div>

      {hint ? (
        <p className="muted" style={{ margin: 0, fontSize: 12 }}>
          {hint}
        </p>
      ) : null}

      {notice ? (
        <p
          role="note"
          data-notice="1"
          style={{
            margin: 0,
            fontSize: 12,
            lineHeight: 1.45,
            padding: "8px 10px",
            borderRadius: 8,
            border: `1px solid ${EXECUTIVE_TONES.warning.border}`,
            background: EXECUTIVE_TONES.warning.background,
            color: EXECUTIVE_TONES.warning.color,
          }}
        >
          {notice}
        </p>
      ) : null}

      {children}
    </section>
  );
}

export interface UnavailableBlockProps {
  title: string;
  /** Худи блоки сервер — сабаб аз он гирифта мешавад. */
  block: ExecutiveSectionBlock<unknown> | null | undefined;
  testId?: string;
}

/**
 * Блоки ДАСТНОРАС — на холӣ ва на хато (§107, §134).
 *
 * Матн ҳатман сабабро мегӯяд: «ин рақам барои чанд лоиҳа ҳисоб намешавад»
 * ва «шумо иҷозат надоред» ду ҳолати ТАМОМАН гуногунанд ва ҳарду аз
 * `reason_key`-и худи сервер меоянд.
 */
export function UnavailableBlock({ title, block, testId }: UnavailableBlockProps) {
  const { t } = useLocale();
  return (
    <AnalyticsBlock title={title} testId={testId}>
      <p
        data-unavailable="1"
        style={{ margin: 0, fontWeight: 600, color: executiveColors.textMuted }}
      >
        {t("executive.sections.unavailable")}
      </p>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>
        {t(unavailableReasonKey(block))}
      </p>
    </AnalyticsBlock>
  );
}

export interface BlockOrNoticeProps<T> {
  title: string;
  hint?: string;
  notice?: string;
  block: ExecutiveSectionBlock<T> | null | undefined;
  testId?: string;
  children: (value: T & { available: true }) => ReactNode;
}

/**
 * `available: true` -> мазмун; вагарна ҳамон блок бо сабаби фаҳмо.
 *
 * Ин ҷои ЯГОНАест, ки шоха ҷудо мешавад — ҳеҷ саҳифа наметавонад онро
 * фаромӯш кунад ва рақами набударо бихонад.
 */
export function BlockOrNotice<T>({
  title,
  hint,
  notice,
  block,
  testId,
  children,
}: BlockOrNoticeProps<T>) {
  if (!isAvailable(block)) return <UnavailableBlock title={title} block={block} testId={testId} />;
  return (
    <AnalyticsBlock title={title} hint={hint} notice={notice} testId={testId}>
      {children(block)}
    </AnalyticsBlock>
  );
}

// =============================================================================
// 4. Кортҳо
// =============================================================================

export interface MetricItem {
  key: string;
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: ExecutiveTone;
}

/** Шабакаи кортҳои KPI аз рӯйхати тайёр — ҳеҷ ҳисоб дар клиент (§31). */
export function MetricCards({
  items,
  footnote,
}: {
  items: readonly MetricItem[];
  footnote?: string;
}) {
  return (
    <KPIGrid footnote={footnote}>
      {items.map((item) => (
        <KPICard
          key={item.key}
          label={item.label}
          value={item.value}
          hint={item.hint}
          tone={item.tone}
        />
      ))}
    </KPIGrid>
  );
}
