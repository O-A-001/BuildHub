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
//
// *** ЧАРО ФИЛТРИ «АМАЛ» ИНТИХОБКУНАНДА ШУД ***
//
// `?action=` мутобиқати ДАҚИҚ ва ҲАРФҲАССОС мекунад, вале ин ҷо майдони
// матни ОЗОД буд. Ченкунӣ дар пойгоҳи зинда: `crm_contact.created` → 1 544
// сатр; `crm_contact` (бе феъл) → 0; `CRM_CONTACT.CREATED` → 0. Ҳар се ҷавоб
// «200 OK» буданд ва ҳеҷ паём набуд — оператор рӯйхати холиро ҳамчун «чунин
// рӯйдод набуд» мехонд. Ҳоло рӯйхат аз `GET /audit-events/actions/` меояд,
// пас ҳар қимат КАФОЛАТ дорад, ки натиҷа медиҳад.
//
// *** ҚИМАТ КОДИ КАНОНИКӢ МЕМОНАД ***
// `<option value={code}>{label}</option>` — DB, API ва филтр бетағйиранд;
// танҳо ТАМҒА тарҷума мешавад. Тамға аз `auditActionLabel` меояд, на аз
// `translate()`: он барои калиди набуда ХУДИ КАЛИДРО бармегардонад ва коди
// нав ба ҷои `zzz.exploded` матни бадтари `audit.action.zzz.exploded`
// мегирифт.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useAuth } from "@buildhub/auth";
import type { AuditActionOption, AuditEvent, Paginated } from "@buildhub/types";
import { ApiClientError } from "@buildhub/api-client";
import {
  auditActionLabel,
  auditModuleName,
  enumLabel,
  errorMessage,
  formatDateTime,
} from "@buildhub/i18n";
import {
  EmptyState as UiEmptyState,
  IconChevronLeft,
  IconChevronRight,
  IconInbox,
  IconSearch,
  bhColors,
  bhRadius,
} from "@buildhub/ui";
import { useLocale } from "../../locale";
import { ErrorBox, Loading, PageHeader } from "../projects/_shared/state";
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

const FILTER_PANEL: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(190px, 1fr))",
  gap: "12px 14px",
  alignItems: "end",
  padding: 14,
  border: `1px solid ${bhColors.border}`,
  borderRadius: bhRadius.lg,
  background: bhColors.surfaceMuted,
};

const FIELD: React.CSSProperties = { display: "block", minWidth: 0 };

const LABEL: React.CSSProperties = {
  display: "block",
  fontSize: 13,
  fontWeight: 600,
  color: bhColors.textStrong,
  lineHeight: "18px",
  marginBottom: 6,
};

function AuditView() {
  const { client } = useAuth();
  const { t, locale } = useLocale();
  const { values, setValue, setValues, reset } = useQueryState<FilterKey>(DEFAULTS);
  const [data, setData] = useState<Paginated<AuditEvent> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actions, setActions] = useState<AuditActionOption[]>([]);

  const page = Math.max(1, Number.parseInt(values.page, 10) || 1);
  // Ҳолати «филтр ҳамаро бурид» аз «маълумот нест» бояд ФАРҚ кунад — вагарна
  // корбар филтри аз ҳад сахтро ҳамчун нокомии система мехонад.
  const activeFilters = (Object.keys(DEFAULTS) as FilterKey[]).filter(
    (key) => key !== "page" && values[key] !== DEFAULTS[key]
  ).length;

  // Каталог ЯК бор бор мешавад ва ба филтрҳо вобаста НЕСТ: он рӯйхати
  // кодҳои ҳамин ширкат аст, на натиҷаи ҷустуҷӯ. Гузоштани он ба effect-и
  // асосӣ ҳар ҳарфи филтр як дархости иловагӣ медод.
  //
  // Хатои бор шудан ХОМӮШ мемонад ва саҳифаро намекушад: журнал худаш кор
  // мекунад ва интихобкунандаи холӣ аз саҳифаи вайрон беҳтар аст. Қимати
  // ҷории филтр ҳамоно дар рӯйхат мемонад (ниг. `actionOptions`).
  useEffect(() => {
    let active = true;
    client
      .auditActions()
      .then((rows) => {
        if (active) setActions(rows);
      })
      .catch(() => {
        if (active) setActions([]);
      });
    return () => {
      active = false;
    };
  }, [client]);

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

  // Қимати ҶОРӢ ҳатман дар рӯйхат мемонад — ҳатто агар каталог онро надиҳад
  // (истиноди мустақим, коди кӯҳна, ё каталог бор нашуд). Бе ин сатр `<select>`
  // қимати ношиносро НАДИДА мегирифт ва браузер ба банди аввал мепарид: филтри
  // корбар хомӯшона гум мешуд, дар ҳоле ки URL ҳанӯз онро дошт.
  const actionOptions = useMemo(() => {
    const known = actions.some((option) => option.code === values.action);
    if (values.action === "" || known) return actions;
    return [
      ...actions,
      {
        code: values.action,
        label_key: `audit.action.${values.action}`,
        object_key: "",
        verb_key: "",
        module: "unknown",
        module_label_key: "audit.module.unknown",
        known: false,
        count: 0,
      } satisfies AuditActionOption,
    ];
  }, [actions, values.action]);

  // Гурӯҳбандӣ бо тартиби ОМАДАНИ сарҳад: backend модулҳоро бо тартиби
  // маънодор мефиристад (аз дастрасӣ ба доменҳои корӣ), на бо алифбо. Тартиби
  // алифбоӣ ин ҷо ҳамон рӯйхати ҳамворро бармегардонд.
  const actionGroups = useMemo(() => {
    const groups: { module: string; options: AuditActionOption[] }[] = [];
    for (const option of actionOptions) {
      const last = groups[groups.length - 1];
      if (last && last.module === option.module) last.options.push(option);
      else groups.push({ module: option.module, options: [option] });
    }
    return groups;
  }, [actionOptions]);

  const total = data?.count ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const rows = data?.results ?? [];

  return (
    <div className="stack">
      <PageHeader
        title={t("nav.audit")}
        meta={
          data ? (
            <span>
              {t("common.total")}: {total}
            </span>
          ) : undefined
        }
      />

      <div data-testid="audit-filters" style={FILTER_PANEL}>
        <label style={FIELD}>
          <span style={LABEL}>{t("field.action")}</span>
          <select
            data-testid="audit-action-filter"
            value={values.action}
            // Ҳар тағйири филтр саҳифаро ба 1 бармегардонад: филтри нав дар
            // саҳифаи 7 қариб ҳамеша холӣ мебарояд ва «чизе нест» менамояд.
            onChange={(e) => setValues({ action: e.target.value, page: "1" })}
          >
            <option value="">{t("common.all")}</option>
            {actionGroups.map((group) => (
              <optgroup key={group.module} label={auditModuleName(locale, group.module)}>
                {group.options.map((option) => (
                  // `value` — коди КАНОНИКӢ. Маҳз ҳамин сатр ба `?action=`
                  // меравад; тарҷума танҳо дар матни намоиш аст.
                  <option key={option.code} value={option.code}>
                    {auditActionLabel(locale, option.code)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label style={FIELD}>
          <span style={LABEL}>{t("field.entity")}</span>
          <input
            type="text"
            value={values.entity_type}
            onChange={(e) => setValues({ entity_type: e.target.value, page: "1" })}
          />
        </label>
        <label style={FIELD}>
          <span style={LABEL}>{t("field.severity")}</span>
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
        <label style={FIELD}>
          <span style={LABEL}>{t("field.dateFrom")}</span>
          <input
            type="date"
            value={values.occurred_after}
            onChange={(e) => setValues({ occurred_after: e.target.value, page: "1" })}
          />
        </label>
        <label style={FIELD}>
          <span style={LABEL}>{t("field.dateTo")}</span>
          <input
            type="date"
            value={values.occurred_before}
            onChange={(e) => setValues({ occurred_before: e.target.value, page: "1" })}
          />
        </label>
        {activeFilters > 0 && (
          <div style={{ alignSelf: "end" }}>
            <button
              type="button"
              className="bh-btn"
              data-variant="secondary"
              onClick={reset}
              data-testid="audit-reset"
            >
              {t("common.reset")}
            </button>
          </div>
        )}
      </div>

      <ErrorBox message={error} />

      {loading && <Loading rows={5} />}

      {!loading && !error && rows.length === 0 && (
        <div data-testid="audit-empty" role="status">
          <UiEmptyState
            variant={activeFilters > 0 ? "noResults" : "empty"}
            icon={activeFilters > 0 ? <IconSearch size={22} /> : <IconInbox size={22} />}
            title={activeFilters > 0 ? t("common.noResults") : t("common.empty")}
            style={{
              border: `1px dashed ${bhColors.borderStrong}`,
              borderRadius: bhRadius.lg,
              background: bhColors.surface,
            }}
          />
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
                    {/* `title` рамзи КАНОНИКИРО нигоҳ медорад: тарҷума матни
                        техникиро иваз мекунад, вале оператори тафтишот бояд
                        ҳамоно тавонад коди дақиқро нусхабардорӣ кунад. */}
                    <td title={a.action} style={{ fontWeight: 500 }}>
                      {auditActionLabel(locale, a.action)}
                    </td>
                    <td title={a.entity_id || undefined}>
                      {a.entity_label || a.entity_type}
                    </td>
                    <td>{enumLabel(locale, "auditSeverity", a.severity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            className="row"
            data-testid="audit-pagination"
            style={{ justifyContent: "space-between", gap: "8px 16px" }}
          >
            <span className="muted" style={{ fontSize: 12 }}>
              {t("common.total")}: {total}
            </span>
            <div className="row" style={{ gap: 6 }}>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                data-size="sm"
                disabled={page <= 1}
                onClick={() => setValue("page", String(page - 1))}
              >
                <IconChevronLeft size={14} />
                {t("common.previous")}
              </button>
              <span style={{ fontSize: 12, color: bhColors.textMuted, padding: "0 4px" }}>
                {t("common.page")} {page} {t("common.of")} {lastPage}
              </span>
              <button
                type="button"
                className="bh-btn"
                data-variant="secondary"
                data-size="sm"
                disabled={page >= lastPage}
                onClick={() => setValue("page", String(page + 1))}
              >
                {t("common.next")}
                <IconChevronRight size={14} />
              </button>
            </div>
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
