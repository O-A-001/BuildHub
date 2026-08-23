"use client";

// Истифодаи ширкатҳо — саҳифаи ҲОСИЛШУДА.
//
// *** ⚠ ДАР BACKEND `GET /platform/usage/` ВУҶУД НАДОРАД ⚠ ***
// `apps/platform_admin/urls.py` ҳеҷ роҳи `usage/` эълон намекунад ва тести
// қарордоди `api-client` маҳз ҳамин набударо сабт мекунад. Аз ин рӯ саҳифа
// аз ДУ ҷавоби мавҷуда сохта мешавад:
//
//   `GET /platform/companies/` -> `user_count`, `project_count`, `plan_code`;
//   `GET /platform/plans/`     -> `limits` барои ҳар код.
//
// Пайванди `plan_code → plan.limits` ҶУСТУҶӮ аст, на ҳисоби клиентӣ: ҳеҷ
// рақам дар мизоҷ ҳисоб намешавад, ду ҷавоби сервер бо калид ба ҳам мепайванданд.
//
// *** ЧАРО КАТАЛОГИ ПЛАНҲО ЯК БОР БОР МЕШАВАД ***
// Каталог хурд аст (даҳҳо сатр) ва ба филтрҳои рӯйхат вобаста нест. Бор
// кардани он дар ҳар тағйири филтр як дархости бефоидаи `platform_read`
// мехӯрд. Он ҳамроҳи саҳифа як бор гирифта мешавад ва то навсозии саҳифа
// мемонад.
//
// *** ЭЗОҲИ КӮҲНАИ «СУТУНИ `storage_bytes` ҲАМЕША "—" АСТ» БАРТАРАФ ШУД ***
// Пештар ин ҷо навишта шуда буд, ки ҳаҷми захира дар сатри рӯйхат УМУМАН
// нест ва танҳо дар `GET /platform/companies/{id}/` мезияд. Аз Phase 17
// `company_rows` онро дар ҳамон як дархости ҷамъбастӣ мефиристад
// (`services_companies._storage_bytes`), пас сутун рақами ВОҚЕИРО нишон
// медиҳад.
//
// ЧИ ТАҒЙИР НАЁФТ: ҲУДУДи захира ин ҷо ҳисоб намешавад. `limits.storage_bytes`
// дар каталоги план байт аст ва муқоисаи он бо ҷамъи кэшшуда рақами
// «истифода/ҳад»-и қариб дурустро месохт — маҳз ҳамон дурӯғи хурде, ки дар
// панели cross-tenant ба қарори нодурусти фурӯш мебарад. Аз ин рӯ сутун
// ТАНҲО ҷамъро нишон медиҳад ва матни ёрирасон инро ошкоро мегӯяд.
//
// ҲЕҶ `parseFloat`: ҳамаи рақамҳои ин экран `IntegerField`-и backend мебошанд;
// `formatBytes` бо `number` кор мекунад ва ин иҷозат аст (ниг. `platformValue`).

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_COMPANY_STATUSES,
  type PlatformCompanyFilters,
  type PlatformCompanyRow,
  type PlatformPlan,
  type PlatformUsageMetricCell,
  type PlatformUsageRow,
} from "@buildhub/types";
import { usePlatformAuth } from "../auth";
import { formatBytes } from "../components/platformValue";
import { describePlatformError, type PlatformErrorState } from "../errors";
import { useLocale } from "../locale";
import {
  PlatformErrorView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
} from "./pageStates";
import { UsageBar } from "./UsageBar";
import { PLATFORM_PAGE_SIZE, optionalFlag, useUrlFilters } from "./urlFilters";

/** Андозаи каталог — планҳо даҳҳоанд, як саҳифа кофист. */
const PLAN_CATALOGUE_PAGE_SIZE = 100;

/**
 * `plan_code -> limits` аз каталоги планҳо.
 *
 * Планҳои АРХИВШУДА низ дохил мешаванд: ширкате, ки ба плани архившуда
 * обуна шудааст, ҳамоно ҳудуди ҳамон планро дорад ва хориҷ кардани он
 * сатрро бе сабаб «номаълум» мекард.
 */
function limitIndex(
  plans: readonly PlatformPlan[],
): Map<string, PlatformPlan["limits"]> {
  const index = new Map<string, PlatformPlan["limits"]>();
  for (const plan of plans) index.set(plan.code, plan.limits);
  return index;
}

function cell(
  used: number,
  limits: PlatformPlan["limits"] | undefined,
  key: string,
): PlatformUsageMetricCell {
  // Каталог планро надорад -> ҳудуд НОМАЪЛУМ (`undefined`), на бемаҳдуд.
  if (limits === undefined) return { used, limit: undefined };
  const limit = limits[key];
  // Калиди набуда дар JSON-и план низ «муқаррар нашуда» аст ва он
  // БЕМАҲДУДИЯТ маъно дорад — ҳамон қоидаи `services_entitlements.get_limit`.
  return { used, limit: limit === undefined ? null : limit };
}

function toUsageRow(
  company: PlatformCompanyRow,
  index: Map<string, PlatformPlan["limits"]>,
): PlatformUsageRow {
  const limits =
    company.plan_code === "" ? undefined : index.get(company.plan_code);
  return {
    company_id: company.id,
    company_name: company.name,
    company_slug: company.slug,
    plan_code: company.plan_code,
    subscription_status: company.subscription_status,
    users: cell(company.user_count, limits, "users"),
    projects: cell(company.project_count, limits, "projects"),
    // БЕ `cell(...)`: ҳудуди захира дар ин сутун ҳисоб намешавад — ниг.
    // docstring-и модул.
    storage_bytes: company.storage_bytes,
  };
}

/** Оё ягон метрикаи сатр аз ҳад гузашт. */
function isOverLimit(row: PlatformUsageRow): boolean {
  return [row.users, row.projects].some(
    (metric) => typeof metric.limit === "number" && metric.used > metric.limit,
  );
}

export function UsageView(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } =
    useUrlFilters("/usage");

  const [companies, setCompanies] = useState<PlatformCompanyRow[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [plans, setPlans] = useState<PlatformPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<PlatformErrorState | null>(null);

  const filters = useMemo<PlatformCompanyFilters>(
    () => ({
      status: (params.get("status") ?? "") as PlatformCompanyFilters["status"],
      plan: params.get("plan") ?? "",
      search: params.get("q") ?? "",
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [page, params],
  );

  // Каталог ЯК БОР — ниг. docstring-и модул.
  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const data = await client.platform.plans.list({
          page_size: PLAN_CATALOGUE_PAGE_SIZE,
        });
        if (!cancelled) setPlans(data.results);
      } catch {
        // Каталог дастрас нашуд (масалан нақши бе `plan_manage`/`company_view`):
        // ҷадвал ҳамоно кор мекунад ва ҳамаи ҳудудҳо «номаълум» мешаванд.
        // Ин аз холӣ кардани тамоми саҳифа беҳтар аст — рақами истифода
        // худаш маълумоти арзишманд аст.
        if (!cancelled) setPlans([]);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await client.platform.companies.list(filters);
      setCompanies(data.results);
      setCount(data.count);
    } catch (caught) {
      setCompanies([]);
      setCount(null);
      setError(describePlatformError(locale, caught, "platform.common.error"));
    } finally {
      setLoading(false);
    }
  }, [client, filters, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  const index = useMemo(() => limitIndex(plans), [plans]);

  const rows = useMemo(() => {
    const mapped = companies.map((company) => toUsageRow(company, index));
    // Филтри «аз ҳад гузашта» МАҲАЛЛӢ аст ва ин қасдан ошкор эълон
    // мешавад: backend чунин филтр надорад, бинобар ин он танҳо саҳифаи
    // ҶОРИРО холӣ мекунад, на тамоми маҷмӯаро. Саҳифабандӣ ҳамоно аз
    // сервер меояд.
    return params.get("over_limit") === "true"
      ? mapped.filter(isOverLimit)
      : mapped;
  }, [companies, index, params]);

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.usage.title")}
        subtitle={t("platform.usage.subtitle")}
      />
      <p className="notice">{t("platform.usage.derivedNotice")}</p>

      <div className="filters">
        <div className="field">
          <label htmlFor="usage-search">
            {t("platform.usage.searchLabel")}
          </label>
          <input
            id="usage-search"
            type="search"
            placeholder={t("platform.usage.searchPlaceholder")}
            defaultValue={params.get("q") ?? ""}
            key={query}
            onBlur={(event) => setParam("q", event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                setParam("q", event.currentTarget.value.trim());
              }
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="usage-status">
            {t("platform.usage.filter.status")}
          </label>
          <select
            id="usage-status"
            value={params.get("status") ?? ""}
            onChange={(event) => setParam("status", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {PLATFORM_COMPANY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {platformStatusLabel(locale, "companyStatus", status)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="usage-plan">{t("platform.usage.filter.plan")}</label>
          <input
            id="usage-plan"
            type="text"
            defaultValue={params.get("plan") ?? ""}
            key={`plan-${query}`}
            onBlur={(event) => setParam("plan", event.target.value.trim())}
          />
        </div>

        <div className="field">
          <label htmlFor="usage-over">
            {t("platform.usage.filter.overLimit")}
          </label>
          <input
            id="usage-over"
            type="checkbox"
            checked={optionalFlag(params, "over_limit") === true}
            onChange={(event) =>
              setParam("over_limit", event.target.checked ? "true" : "")
            }
          />
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {error !== null ? <PlatformErrorView state={error} t={t} /> : null}
      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}
      {!loading && error === null && rows.length === 0 ? (
        <p className="muted">{t("platform.usage.empty")}</p>
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.usage.column.company")}</th>
                <th>{t("platform.usage.column.plan")}</th>
                <th>{t("platform.usage.column.subscription")}</th>
                <th>{t("platform.usage.column.users")}</th>
                <th>{t("platform.usage.column.projects")}</th>
                <th>{t("platform.usage.column.storage")}</th>
                <th>{t("platform.usage.column.details")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.company_id}>
                  <td data-label={t("platform.usage.column.company")}>
                    <Link href={`/companies/${row.company_id}`}>
                      {row.company_name}
                    </Link>
                  </td>
                  <td data-label={t("platform.usage.column.plan")}>
                    {row.plan_code === "" ? "—" : row.plan_code}
                  </td>
                  <td data-label={t("platform.usage.column.subscription")}>
                    {row.subscription_status === "" ? (
                      t("platform.companies.noSubscription")
                    ) : (
                      <PlatformStatusPlate code={row.subscription_status}>
                        {platformStatusLabel(
                          locale,
                          "subscriptionStatus",
                          row.subscription_status,
                        )}
                      </PlatformStatusPlate>
                    )}
                  </td>
                  <td data-label={t("platform.usage.column.users")}>
                    <UsageBar
                      label={t("platform.usage.column.users")}
                      cell={row.users}
                      t={t}
                    />
                  </td>
                  <td data-label={t("platform.usage.column.projects")}>
                    <UsageBar
                      label={t("platform.usage.column.projects")}
                      cell={row.projects}
                      t={t}
                    />
                  </td>
                  {/*
                    Ҷамъи ВОҚЕӢ, вале БЕ муқоиса бо ҳудуд — ниг. docstring-и
                    модул. `title` маънои рақамро мегӯяд, то оператор онро
                    ҳамчун «истифода нисбат ба ҳад» нахонад.
                  */}
                  <td
                    data-label={t("platform.usage.column.storage")}
                    title={t("platform.usage.storageUnavailable")}
                  >
                    {formatBytes(row.storage_bytes, t, locale)}
                  </td>
                  <td data-label={t("platform.usage.column.details")}>
                    <Link href={`/companies/${row.company_id}`}>
                      {t("platform.usage.openCompany")}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <PlatformPager
        page={page}
        count={count}
        pageSize={PLATFORM_PAGE_SIZE}
        onGo={goToPage}
        t={t}
      />
    </section>
  );
}
