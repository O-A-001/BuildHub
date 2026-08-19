"use client";

// Журнали аудит — рӯйхати филтршаванда ва саҳифабандишаванда.
//
// *** ЧАРО ИН САҲИФА АЗ НАВ НАВИШТА ШУД ***
//
// Нусхаи пешин `client.auditEvents()`-ро БЕ ягон параметр даъват мекард ва
// танҳо саҳифаи ЯКУМи 46 000+ сатрро нишон медод. Аз ҳама бадтараш: сутуни
// ИҶРОКУНАНДА умуман набуд — яъне журнали аудит ба саволе, ки барои он вуҷуд
// дорад («КӢ ин корро кард?»), ҷавоб дода наметавонист.
//
// Backend панҷ филтр + диапазони сана (`AuditEventFilter`) ва майдони
// `actor_name`-ро аллакай медиҳад; ин ҷо танҳо истеъмолкунандаи он сохта
// мешавад.

import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { AuditEvent, Paginated } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import { enumLabel, errorMessage, formatDateTime } from "@buildhub/i18n";
import { useLocale } from "../../locale";
import { useQueryState } from "../../components/useQueryState";

const PAGE_SIZE = 25;

const SEVERITIES = ["info", "notice", "warning", "critical"] as const;

const DEFAULTS = {
  action: "",
  entity_type: "",
  severity: "",
  occurred_after: "",
  occurred_before: "",
  page: "1",
} as const;

type FilterKey = keyof typeof DEFAULTS;

// `<input type="date">` `YYYY-MM-DD` медиҳад, вале backend `IsoDateTimeFilter`
// дорад ва канорҳо ФАРОГИРАНД. Бе вақт «то 31 август» ҳамаи рӯйдодҳои худи
// 31-ро мепартофт (`2026-08-31T00:00:00` аз `10:15` хурдтар аст).
function dayStart(value: string): string {
  return value ? `${value}T00:00:00` : "";
}
function dayEnd(value: string): string {
  return value ? `${value}T23:59:59` : "";
}

function AuditView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const { values, setValue, setValues, reset } = useQueryState<FilterKey>(DEFAULTS);
  const [data, setData] = useState<Paginated<AuditEvent> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const page = Math.max(1, Number.parseInt(values.page, 10) || 1);
  // Ҳолати «филтр ҳамаро бурид» аз «маълумот нест» бояд ФАРҚ кунад — вагарна
  // корбар филтри аз ҳад сахтро ҳамчун нокомии система мехонад.
  const activeFilters = (Object.keys(DEFAULTS) as FilterKey[]).filter(
    (key) => key !== "page" && values[key] !== DEFAULTS[key]
  ).length;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const params: Record<string, string | number> = { page, page_size: PAGE_SIZE };
    if (values.action) params.action = values.action;
    if (values.entity_type) params.entity_type = values.entity_type;
    if (values.severity) params.severity = values.severity;
    if (values.occurred_after) params.occurred_after = dayStart(values.occurred_after);
    if (values.occurred_before) params.occurred_before = dayEnd(values.occurred_before);
    client
      .auditEvents(params)
      .then((r) => {
        if (active) setData(r);
      })
      .catch((e) => {
        if (!active) return;
        setError(
          e instanceof ApiClientError
            ? errorMessage(locale, e.code, e.message)
            : t("common.unknownError")
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    client,
    locale,
    t,
    page,
    values.action,
    values.entity_type,
    values.severity,
    values.occurred_after,
    values.occurred_before,
  ]);

  const total = data?.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = data?.results ?? [];

  return (
    <div className="stack">
      <h1>{t("nav.audit")}</h1>

      <div className="row" data-testid="audit-filters">
        <label>
          {t("field.action")}
          <input
            type="text"
            value={values.action}
            // Ҳар тағйири филтр саҳифаро ба 1 бармегардонад: филтри нав дар
            // саҳифаи 7 қариб ҳамеша холӣ мебарояд ва «чизе нест» менамояд.
            onChange={(e) => setValues({ action: e.target.value, page: "1" })}
          />
        </label>
        <label>
          {t("field.entity")}
          <input
            type="text"
            value={values.entity_type}
            onChange={(e) => setValues({ entity_type: e.target.value, page: "1" })}
          />
        </label>
        <label>
          {t("field.severity")}
          <select
            value={values.severity}
            onChange={(e) => setValues({ severity: e.target.value, page: "1" })}
          >
            <option value="">{t("common.all")}</option>
            {SEVERITIES.map((code) => (
              <option key={code} value={code}>
                {enumLabel(locale, "auditSeverity", code)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("field.dateFrom")}
          <input
            type="date"
            value={values.occurred_after}
            onChange={(e) => setValues({ occurred_after: e.target.value, page: "1" })}
          />
        </label>
        <label>
          {t("field.dateTo")}
          <input
            type="date"
            value={values.occurred_before}
            onChange={(e) => setValues({ occurred_before: e.target.value, page: "1" })}
          />
        </label>
        {activeFilters > 0 && (
          <button type="button" onClick={reset} data-testid="audit-reset">
            {t("common.reset")}
          </button>
        )}
      </div>

      {error && <div className="error">{error}</div>}

      {loading && <div>{t("common.loading")}</div>}

      {!loading && !error && rows.length === 0 && (
        <div className="muted" data-testid="audit-empty">
          {activeFilters > 0 ? t("common.noResults") : t("common.empty")}
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{t("field.occurredAt")}</th>
                  <th>{t("field.actor")}</th>
                  <th>{t("field.action")}</th>
                  <th>{t("field.entity")}</th>
                  <th>{t("field.severity")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id}>
                    {/* `toLocaleString()`-и хом locale-и БРАУЗЕРро мегирифт,
                        на locale-и барнома — корбари тоҷикӣ санаи англисӣ
                        мебинад, агар браузераш англисӣ бошад. */}
                    <td>{formatDateTime(locale, a.occurred_at)}</td>
                    <td title={a.actor_role || undefined}>
                      {a.actor_name || t("source.system")}
                    </td>
                    <td>{a.action}</td>
                    <td title={a.entity_id || undefined}>
                      {a.entity_label || a.entity_type}
                    </td>
                    <td>{enumLabel(locale, "auditSeverity", a.severity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="row" data-testid="audit-pagination">
            <span className="muted">
              {t("common.total")}: {total}
            </span>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setValue("page", String(page - 1))}
            >
              {t("common.previous")}
            </button>
            <span>
              {t("common.page")} {page} {t("common.of")} {lastPage}
            </span>
            <button
              type="button"
              disabled={page >= lastPage}
              onClick={() => setValue("page", String(page + 1))}
            >
              {t("common.next")}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default function AuditPage() {
  // `useQueryState` `useSearchParams`-ро истифода мебарад — App Router барои он
  // марзи `<Suspense>`-ро ТАЛАБ мекунад, вагарна build-и статикӣ меафтад.
  return (
    <Suspense fallback={null}>
      <AuditView />
    </Suspense>
  );
}
