"use client";

// Экрани «ВАЗИФАҲО» — рӯйхати корӣ бо филтрҳои САРВЕРӢ.
//
// =============================================================================
// *** ЧАРО ҲАР ФИЛТР БА СЕРВЕР МЕРАВАД ***
// =============================================================================
//
// Васваса чунин буд: як бор рӯйхатро кашем ва дар телефон филтр кунем. Ин ду
// хатои воқеӣ месохт:
//
//   1. ТРАФИК. «Рӯйхати ман» аз тамоми лоиҳа фарқ дорад — бидуни филтри
//      серверӣ телефон садҳо сатрро аз интернети сайт мегузаронд.
//   2. РАҚАМИ ДУРӮҒ. Пагинатсия `count`-ро аз queryset-и ФИЛТРНАШУДА мегирад.
//      «12 вазифа»-и филтри маҳаллӣ аслан «12 аз 20-и саҳифаи аввал» мебуд, ва
//      прораб онро ҳамчун ҳақиқат мехонд.
//
// Backend маҳз барои ҳамин `apps/construction/filters_field.py`-ро дорад:
// `?assigned_to_me`, `?overdue`, `?status_in` ва ҳудуди `planned_end_date`.
// Қимати нодуруст 400 мегирад, на рӯйхати холӣ — яъне хатои имло хомӯшона ба
// «ҳеҷ чиз ёфт нашуд» табдил намеёбад.
//
// =============================================================================
// *** ЧАРО РӮЙХАТИ ҲОЛАТ ИН ҶО ҲАСТ, ВАЛЕ МАТРИТСАИ ГУЗАРИШ НЕ ***
// =============================================================================
//
// `CONSTRUCTION_TASK_STATUSES` рӯйхати ҚИМАТҲОи майдон аст (ҳамон `choices`-и
// модел) ва барои ФИЛТР лозим аст. Он ҳеҷ чиз дар бораи он намегӯяд, ки аз
// кадом ҳолат ба кадом ҳолат гузаштан МУМКИН аст — ва маҳз ҳамон дониш дар
// frontend МАМНӮЪ аст. Матритса танҳо аз `allowed_transitions`-и сервер меояд
// (ниг. `task-detail-view.tsx`).

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAuth } from "@buildhub/auth";
import { ApiClientError } from "@buildhub/api-client";
import { fieldErrorMessage } from "@buildhub/i18n";
import {
  CONSTRUCTION_TASK_PRIORITIES,
  CONSTRUCTION_TASK_STATUSES,
  type ConstructionTaskFilters,
  type ConstructionTaskListItem,
  type ConstructionTaskPriority,
  type ConstructionTaskStatus,
} from "@buildhub/types";

import { useLocale } from "../../../locale";
import {
  FieldBadge,
  FieldEmptyState,
  FieldErrorState,
  FieldLoadingState,
  FieldPageHeader,
  fieldCardStyle,
  fieldColors,
  fieldRoutes,
  fieldStripeStyle,
  type FieldTone,
} from "../shared";

/**
 * Филтрҳои НАВи `GET /construction/tasks/`.
 *
 * `assigned_to_me` ва `overdue` дар `apps/construction/filters_field.py` ҳастанд,
 * вале `ConstructionTaskFilters`-и `@buildhub/types` ҳанӯз надорад ва он пакет
 * ба ин мавҷ тааллуқ надорад. Васеъшавии маҳаллӣ ҳамон қарордодро ошкоро
 * тасвир мекунад ва рӯзи навсозии типҳо ин эълон бе ягон тағйири даъват нест
 * мешавад.
 *
 * *** ЧАРО ИН ҶО, НА ДАР `today-view` ***
 * Эълон аз рӯзи аввал дар `today-view` буд, зеро экрани «Имрӯз» шумораи
 * вазифаҳоро ХУДАШ мешумурд. Ҳоло он рақамҳо аз `field/today/` меоянд ва он
 * экран филтри домениро УМУМАН намебинад — ягона соҳиби ин тип экрани
 * вазифаҳост.
 */
export type FieldTaskFilters = ConstructionTaskFilters & {
  assigned_to_me?: boolean;
  overdue?: boolean;
  status_in?: string;
  planned_end_date__gte?: string;
  planned_end_date__lte?: string;
};

// =============================================================================
// 1. Ҳолати филтр
// =============================================================================

export interface FieldTaskFilterState {
  mine: boolean;
  dueToday: boolean;
  overdue: boolean;
  status: ConstructionTaskStatus | "";
  priority: ConstructionTaskPriority | "";
}

/**
 * Ҳолати ПЕШФАРЗ — «аз они ман».
 *
 * Барномаи майдонӣ бо саволи «ман имрӯз чӣ кор мекунам?» кушода мешавад, на бо
 * «дар ширкат чӣ ҳаст?». Рӯйхати пурраи лоиҳа дар телефон ҳеҷ гоҳ ҷавоби
 * даркорӣ набуд ва танҳо трафикро мехӯрд.
 */
export const FIELD_TASK_FILTER_DEFAULTS: FieldTaskFilterState = {
  mine: true,
  dueToday: false,
  overdue: false,
  status: "",
  priority: "",
};

/** Санаи МАҲАЛЛИИ имрӯз дар шакли `YYYY-MM-DD`. */
export function localToday(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = `${now.getMonth() + 1}`.padStart(2, "0");
  const day = `${now.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Ҳолати филтр -> параметрҳои дархост.
 *
 * Функсияи СОФ: тест метавонад ҳар комбинатсияро бе дарахти React бисанҷад ва
 * ошкоро бубинад, ки кадом параметр ба сервер меравад.
 *
 * `overdue` ва `dueToday` ҳамзамон маъно надоранд — «мӯҳлат имрӯз» ва «мӯҳлат
 * гузашт» маҷмӯаҳои ҷудоанд ва якҷоя ҳамеша рӯйхати холӣ медоданд. Аз ин рӯ
 * `overdue` бартарӣ дорад ва ҳудуди сана он гоҳ фиристода намешавад.
 */
export function buildTaskParams(
  filters: FieldTaskFilterState,
  options: { page?: number; pageSize?: number; today?: string } = {}
): FieldTaskFilters {
  const params: FieldTaskFilters = {
    page: options.page ?? 1,
    page_size: options.pageSize ?? 20,
    ordering: "planned_end_date",
  };
  if (filters.mine) params.assigned_to_me = true;
  if (filters.overdue) params.overdue = true;
  else if (filters.dueToday) {
    const day = options.today ?? localToday();
    params.planned_end_date__gte = day;
    params.planned_end_date__lte = day;
  }
  if (filters.status !== "") params.status = filters.status;
  if (filters.priority !== "") params.priority = filters.priority;
  return params;
}

// =============================================================================
// 2. Оҳанги ҳолат ва афзалият
// =============================================================================
//
// Ин харитаҳо танҳо РАНГанд ва ҳеҷ маънои доменӣ надоранд: ҳар нишона матни
// худро низ дорад (§28). Коди ношинос ба `neutral` меафтад.

const STATUS_TONES: Readonly<Record<string, FieldTone>> = {
  in_progress: "info",
  blocked: "danger",
  on_hold: "warning",
  completed: "success",
  verified: "success",
  cancelled: "neutral",
};

const PRIORITY_TONES: Readonly<Record<string, FieldTone>> = {
  high: "warning",
  urgent: "danger",
};

// =============================================================================
// 3. Экран
// =============================================================================

export function FieldTasksView() {
  const { t, locale } = useLocale();
  const { client } = useAuth();

  const [filters, setFilters] = useState<FieldTaskFilterState>(FIELD_TASK_FILTER_DEFAULTS);
  const [items, setItems] = useState<readonly ConstructionTaskListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiClientError | Error | null>(null);

  // Филтр иваз шуд -> ҳамеша аз саҳифаи ЯКУМ. Бе ин корбар дар саҳифаи 3-и
  // филтри нав меафтод ва рӯйхати холиро ҳамчун «чизе нест» мехонд.
  const filterKey = JSON.stringify(filters);
  useEffect(() => {
    setPage(1);
  }, [filterKey]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    client.construction.tasks
      .list(buildTaskParams(filters, { page }))
      .then((response) => {
        if (cancelled) return;
        setTotal(response.count);
        // Саҳифаи 1 рӯйхатро иваз мекунад, саҳифаи баъдӣ ба он ИЛОВА мешавад —
        // дар телефон «бештар» табиитар аз рақами саҳифа аст.
        setItems((current) => (page === 1 ? response.results : [...current, ...response.results]));
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setError(caught instanceof Error ? caught : new Error(String(caught)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [client, filterKey, page, filters]);

  const toggle = useCallback((key: "mine" | "dueToday" | "overdue") => {
    setFilters((current) => ({ ...current, [key]: !current[key] }));
  }, []);

  const errorText = useMemo(() => {
    if (error === null) return null;
    if (error instanceof ApiClientError) return fieldErrorMessage(locale, error.code, error.message);
    return fieldErrorMessage(locale, "network_error");
  }, [error, locale]);

  const hasMore = items.length < total;
  const filtered =
    filters.dueToday || filters.overdue || filters.status !== "" || filters.priority !== "";

  return (
    <section data-testid="field-tasks">
      <FieldPageHeader title={t("field.tasks.title")} />

      <div
        role="group"
        aria-label={t("field.tasks.filter.label")}
        style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}
      >
        <FilterChip
          label={t("field.tasks.filter.mine")}
          active={filters.mine}
          onToggle={() => toggle("mine")}
          testId="field-tasks-filter-mine"
        />
        <FilterChip
          label={t("field.tasks.filter.today")}
          active={filters.dueToday}
          onToggle={() => toggle("dueToday")}
          testId="field-tasks-filter-today"
        />
        <FilterChip
          label={t("field.tasks.filter.overdue")}
          active={filters.overdue}
          onToggle={() => toggle("overdue")}
          testId="field-tasks-filter-overdue"
        />
      </div>

      <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
        <label style={{ display: "grid", gap: 6 }}>
          <span className="bhfl-label" style={{ marginBottom: 0 }}>{t("field.tasks.filter.status")}</span>
          <select
            className="bhfl-input"
            data-testid="field-tasks-filter-status"
            value={filters.status}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                status: event.target.value as ConstructionTaskStatus | "",
              }))
            }
          >
            <option value="">{t("field.tasks.filter.any")}</option>
            {CONSTRUCTION_TASK_STATUSES.map((code) => (
              <option key={code} value={code}>
                {t(`construction.status.${code}`)}
              </option>
            ))}
          </select>
        </label>

        <label style={{ display: "grid", gap: 6 }}>
          <span className="bhfl-label" style={{ marginBottom: 0 }}>{t("field.tasks.filter.priority")}</span>
          <select
            className="bhfl-input"
            data-testid="field-tasks-filter-priority"
            value={filters.priority}
            onChange={(event) =>
              setFilters((current) => ({
                ...current,
                priority: event.target.value as ConstructionTaskPriority | "",
              }))
            }
          >
            <option value="">{t("field.tasks.filter.any")}</option>
            {CONSTRUCTION_TASK_PRIORITIES.map((code) => (
              <option key={code} value={code}>
                {t(`construction.priority.${code}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error !== null && items.length === 0 ? (
        <FieldErrorState
          message={errorText}
          requestId={error instanceof ApiClientError ? error.requestId : null}
          onRetry={() => setPage(1)}
        />
      ) : null}

      {loading && items.length === 0 ? <FieldLoadingState rows={4} /> : null}

      {!loading && error === null && items.length === 0 ? (
        <FieldEmptyState
          variant={filtered ? "noResults" : "empty"}
          title={filtered ? undefined : t("field.tasks.empty")}
          hint={filtered ? undefined : t("field.tasks.emptyHint")}
        />
      ) : null}

      {items.length === 0 ? null : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 10 }}>
          {items.map((task) => (
            <li key={task.id}>
              {/*
                `overdue` аз ҳолати ФИЛТР меояд, на аз ҳисоби маҳаллӣ: вақте
                филтр фаъол аст, ҳар сатри ҷавоб аз рӯи таърифи СЕРВЕР
                мӯҳлатгузашта аст.
              */}
              <TaskCard task={task} overdue={filters.overdue} />
            </li>
          ))}
        </ul>
      )}

      {hasMore ? (
        <button
          type="button"
          className="bhfl-btn"
          style={{ marginTop: 12 }}
          disabled={loading}
          onClick={() => setPage((value) => value + 1)}
          data-testid="field-tasks-more"
        >
          {loading ? t("field.common.loading") : t("field.common.action.open")}
        </button>
      ) : null}
    </section>
  );
}

interface FilterChipProps {
  label: string;
  active: boolean;
  onToggle: () => void;
  testId: string;
}

/**
 * Чипи филтр — тугмаи `aria-pressed`.
 *
 * `aria-pressed` ҳам ҳолати дастрасӣ ва ҳам ҳадафи услуб аст: варақаи `bhfl-`
 * маҳз аз рӯи ҳамин атрибут намуди «интихобшуда»-ро медиҳад. Синфи ҷудои
 * `is-active` нусхаи дуюми ҳамон ҳақиқат мешуд (ҳамон қоидаи навори поёнӣ).
 */
function FilterChip({ label, active, onToggle, testId }: FilterChipProps) {
  return (
    <button
      type="button"
      className="bhfl-btn bhfl-btn-inline"
      data-testid={testId}
      aria-pressed={active}
      onClick={onToggle}
    >
      {label}
    </button>
  );
}

/**
 * Корти вазифа.
 *
 * *** ЧАРО «МӮҲЛАТ ГУЗАШТ» ИН ҶО ҲИСОБ НАМЕШАВАД ***
 * Ҳисоби маҳаллӣ ду шартро талаб мекунад: сана гузаштааст ВА кор ҳанӯз тамом
 * нашудааст. Шарти дуюм маънои «кадом ҳолат хотимавист»-ро дар frontend такрор
 * мекард — ҳамон дониш, ки танҳо ба сервер тааллуқ дорад
 * (`filters_field.TASK_OPEN_STATUSES`). Он гоҳ илова кардани ҳолати нав дар
 * backend ин рӯйхатро хомӯшона нодуруст мекард ва прораб вазифаи анҷомёфтаро
 * «дер монда» медид. Аз ин рӯ нишона танҳо аз ҷавоби ФИЛТРи сервер меояд.
 */
function TaskCard({ task, overdue }: { task: ConstructionTaskListItem; overdue: boolean }) {
  const { t } = useLocale();
  // Стрипи корт: мӯҳлатгузашта сурх аст, вагарна оҳанги ҳолат. Ҳамон маъно дар
  // плейтҳои поён бо матн такрор мешавад (§28).
  const stripe: FieldTone = overdue ? "danger" : (STATUS_TONES[task.status] ?? "neutral");

  return (
    <Link
      href={`${fieldRoutes.tasks}/${task.id}`}
      className="bhfl-touch bhfl-card-link"
      data-testid="field-task-card"
      style={{ ...fieldCardStyle, ...fieldStripeStyle(stripe), gap: 8 }}
    >
      <span className="bhfl-clamp-2" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.3 }}>
        {task.title}
      </span>
      <span style={{ fontSize: 13, color: fieldColors.textMuted }}>{task.project_name}</span>

      <span style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        <FieldBadge
          tone={STATUS_TONES[task.status] ?? "neutral"}
          label={t(`construction.status.${task.status}`)}
        />
        <FieldBadge
          tone={PRIORITY_TONES[task.priority] ?? "neutral"}
          label={t(`construction.priority.${task.priority}`)}
          withDot={false}
        />
        {overdue ? <FieldBadge tone="danger" label={t("field.tasks.card.overdue")} /> : null}
      </span>

      <span style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 13 }}>
        <span style={{ color: fieldColors.textMuted }}>
          {task.planned_end_date === null
            ? t("field.tasks.card.noDue")
            : `${t("field.tasks.card.due")}: ${task.planned_end_date}`}
        </span>
        <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
          {t("field.tasks.card.progress")}: {task.progress_percent}%
        </span>
      </span>
    </Link>
  );
}
