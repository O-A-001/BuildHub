"use client";

// Рӯйхати ширкатҳо (§17).
//
// *** ЧАРО ФИЛТРҲО ДАР URL ЗИНДАГӢ МЕКУНАНД ***
// Кори ҳаррӯзаи оператор аз ҳамин экран сар мешавад ва натиҷаи он ба ҳамкор
// фиристода мешавад («ин рӯйхатро бин»). Ҳолати дохилии React истинодро
// бемаъно мекард: ҳамон URL ба ҳар кас рӯйхати ДИГАР нишон медод. Ҳамчунин
// тугмаи «Бозгашт»-и браузер бе ин филтрҳоро гум мекард ва оператор аз нав
// сар мекард.
//
// `router.replace` (на `push`) истифода мешавад: ҳар зарбаи филтр як сабти
// таърих месохт ва «Бозгашт» ба ҷои саҳифаи қаблӣ филтри қаблиро мебаровард.
//
// *** ЧАРО `<Suspense>` ДАР ҲАМИН ФАЙЛ ***
// `useSearchParams()` дар саҳифаи пешрендершаванда ҳатман дар дохили Suspense
// бошад — вагарна `next build` бо «useSearchParams() should be wrapped in a
// suspense boundary» меафтад (ҳамон дарси Phase 8/9: `tsc` инро НАМЕБИНАД,
// танҳо build мебинад). Компоненти дохилӣ ҚАСДАН экспорт НАМЕШАВАД: дар
// `page.tsx` танҳо `default` ва `metadata` иҷозат аст.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatDateTime, platformStatusLabel } from "@buildhub/i18n";
import {
  PLATFORM_COMPANY_STATUSES,
  type PlatformCompanyFilters,
  type PlatformCompanyRow,
} from "@buildhub/types";
import { usePlatformAuth } from "../../auth";
import { orDash } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import {
  PlatformEmptyView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
} from "../../features/pageStates";
import { hasActiveFilters } from "../../features/urlFilters";
import { useLocale } from "../../locale";

/** Андозаи саҳифа — ҳамон пешфарзи `DefaultPageNumberPagination`. */
const PAGE_SIZE = 25;

function CompaniesTable() {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const router = useRouter();
  const params = useSearchParams();
  /**
   * Калиди СОБИТи query.
   *
   * *** ЧАРО НА ХУДИ `params` ***
   * `useSearchParams()` дар ҳар render объекти НАВи `URLSearchParams`
   * бармегардонад. Гузоштани он ба вобастагии `useMemo` маънои онро дошт, ки
   * `filters` ҳар дафъа шахсияти нав мегирад, `useEffect` дубора оташ мегирад,
   * `setState` render-и навбатиро меорад — ва ҳалқа ҳеҷ гоҳ намеистад. Сатр
   * бошад бо қимат муқоиса мешавад ва ҳалқаро мебандад.
   */
  const query = params.toString();

  const [rows, setRows] = useState<PlatformCompanyRow[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  /**
   * Филтрҳо АЗ URL хонда мешаванд — ҳамин ягона манбаи ҳақиқат аст.
   *
   * `""` ва `undefined` фарқ мекунанд: `trial=false` дар backend маънои
   * «танҳо ғайри-trial»-ро дорад, на «ҳама». Аз ин рӯ байрақҳо танҳо вақте
   * фиристода мешаванд, ки дар URL ошкоро `true` бошанд.
   */
  const filters = useMemo<PlatformCompanyFilters>(() => {
    const current = new URLSearchParams(query);
    const pageNumber = Number(current.get("page") ?? "1");
    return {
      status: (current.get("status") ?? "") as PlatformCompanyFilters["status"],
      plan: current.get("plan") ?? "",
      country: current.get("country") ?? "",
      created_from: current.get("created_from") ?? "",
      created_to: current.get("created_to") ?? "",
      trial: current.get("trial") === "true" ? true : undefined,
      suspended: current.get("suspended") === "true" ? true : undefined,
      search: current.get("search") ?? "",
      page: Number.isFinite(pageNumber) && pageNumber > 0 ? pageNumber : 1,
      page_size: PAGE_SIZE,
    };
  }, [query]);

  const page = filters.page ?? 1;

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setErrorKey(null);
      try {
        const data = await client.platform.companies.list(filters);
        if (cancelled) return;
        setRows(data.results);
        setCount(data.count);
      } catch (error) {
        if (cancelled) return;
        setRows([]);
        setCount(null);
        setErrorKey(platformErrorKey(locale, error, "platform.common.error"));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [client, filters, locale]);

  /** Як филтрро дар URL мегузорад ва саҳифаро ба аввал бармегардонад. */
  const setParam = useCallback(
    (key: string, value: string) => {
      const next = new URLSearchParams(query);
      if (value === "") next.delete(key);
      else next.set(key, value);
      // Ҳар тағйири филтр саҳифабандиро бемаъно мекунад: саҳифаи 7-и
      // рӯйхати кӯҳна ба саҳифаи 7-и рӯйхати НАВ рост намеояд.
      next.delete("page");
      const updated = next.toString();
      router.replace(updated === "" ? "/companies" : `/companies?${updated}`);
    },
    [query, router]
  );

  const goToPage = useCallback(
    (target: number) => {
      const next = new URLSearchParams(query);
      next.set("page", String(target));
      router.replace(`/companies?${next.toString()}`);
    },
    [query, router]
  );

  return (
    <section>
      <PlatformPageHeader
        title={t("platform.companies.title")}
        subtitle={t("platform.companies.subtitle")}
      />

      <div className="filters">
        <div className="field">
          <label htmlFor="filter-search">{t("platform.companies.searchLabel")}</label>
          <input
            id="filter-search"
            type="search"
            placeholder={t("platform.companies.searchPlaceholder")}
            defaultValue={filters.search ?? ""}
            onBlur={(event) => setParam("search", event.target.value.trim())}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                setParam("search", event.currentTarget.value.trim());
              }
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-status">{t("platform.companies.filter.status")}</label>
          <select
            id="filter-status"
            value={filters.status ?? ""}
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
          <label htmlFor="filter-plan">{t("platform.companies.filter.plan")}</label>
          <input
            id="filter-plan"
            type="text"
            defaultValue={filters.plan ?? ""}
            onBlur={(event) => setParam("plan", event.target.value.trim())}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-country">{t("platform.companies.filter.country")}</label>
          <input
            id="filter-country"
            type="text"
            defaultValue={filters.country ?? ""}
            onBlur={(event) => setParam("country", event.target.value.trim())}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-created-from">
            {t("platform.companies.filter.createdFrom")}
          </label>
          <input
            id="filter-created-from"
            type="date"
            defaultValue={filters.created_from ?? ""}
            onChange={(event) => setParam("created_from", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-created-to">{t("platform.companies.filter.createdTo")}</label>
          <input
            id="filter-created-to"
            type="date"
            defaultValue={filters.created_to ?? ""}
            onChange={(event) => setParam("created_to", event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-trial">{t("platform.companies.filter.trial")}</label>
          <input
            id="filter-trial"
            type="checkbox"
            checked={filters.trial === true}
            onChange={(event) => setParam("trial", event.target.checked ? "true" : "")}
          />
        </div>

        <div className="field">
          <label htmlFor="filter-suspended">{t("platform.companies.filter.suspended")}</label>
          <input
            id="filter-suspended"
            type="checkbox"
            checked={filters.suspended === true}
            onChange={(event) => setParam("suspended", event.target.checked ? "true" : "")}
          />
        </div>

        <button type="button" onClick={() => router.replace("/companies")}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && errorKey === null && rows.length === 0 ? (
        <PlatformEmptyView filtered={hasActiveFilters(new URLSearchParams(query))} t={t} />
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.companies.column.name")}</th>
                <th>{t("platform.companies.column.slug")}</th>
                <th>{t("platform.companies.column.status")}</th>
                <th>{t("platform.companies.column.owner")}</th>
                <th>{t("platform.companies.column.plan")}</th>
                <th>{t("platform.companies.column.subscription")}</th>
                <th>{t("platform.companies.column.users")}</th>
                <th>{t("platform.companies.column.projects")}</th>
                <th>{t("platform.companies.column.createdAt")}</th>
                <th>{t("platform.companies.column.lastActivity")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.companies.column.name")}>
                    <Link href={`/companies/${row.id}`}>{row.name}</Link>
                  </td>
                  <td data-label={t("platform.companies.column.slug")}>{row.slug}</td>
                  <td data-label={t("platform.companies.column.status")}>
                    <PlatformStatusPlate code={row.status}>
                      {platformStatusLabel(locale, "companyStatus", row.status)}
                    </PlatformStatusPlate>
                  </td>
                  <td data-label={t("platform.companies.column.owner")}>
                    {row.owner_email === ""
                      ? t("platform.companies.noOwner")
                      : row.owner_email}
                  </td>
                  <td data-label={t("platform.companies.column.plan")}>{orDash(row.plan_code)}</td>
                  <td data-label={t("platform.companies.column.subscription")}>
                    {row.subscription_status === "" ? (
                      t("platform.companies.noSubscription")
                    ) : (
                      <PlatformStatusPlate code={row.subscription_status}>
                        {platformStatusLabel(
                          locale,
                          "subscriptionStatus",
                          row.subscription_status
                        )}
                      </PlatformStatusPlate>
                    )}
                  </td>
                  <td data-label={t("platform.companies.column.users")}>{row.user_count}</td>
                  <td data-label={t("platform.companies.column.projects")}>{row.project_count}</td>
                  <td data-label={t("platform.companies.column.createdAt")}>
                    {formatDateTime(locale, row.created_at)}
                  </td>
                  <td data-label={t("platform.companies.column.lastActivity")}>
                    {orDash(formatDateTime(locale, row.last_activity_at))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {/*
        Ин ҷо нусхаи ДАСТИИ ҳамон pager буд — маҳз барои ҳамин ислоҳи
        «ҳангоми хато 0 нанавис» онро аз ёд мебаровард. Компоненти муштарак
        ягона ҷои ин мантиқ мешавад.
      */}
      <PlatformPager page={page} count={count} pageSize={PAGE_SIZE} onGo={goToPage} t={t} />
    </section>
  );
}

export default function CompaniesPage() {
  // `fallback` матни тарҷумашуда НАДОРАД: `useLocale()` дар дохили `Suspense`
  // ҳанӯз дастрас нест ва даъвати он ин ҷо ҳалқаи вобастагӣ месохт. Ин ҳолат
  // дар браузер як фрейм давом мекунад.
  return (
    <Suspense fallback={null}>
      <CompaniesTable />
    </Suspense>
  );
}
