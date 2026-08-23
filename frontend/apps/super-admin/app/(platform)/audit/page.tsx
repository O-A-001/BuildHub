"use client";

// Журнали аудити САТҲИ ПЛАТФОРМА.
//
// *** ЧАРО ФАҚАТ СЕ ФИЛТР ***
// `PlatformAuditView` маҳз `action`, `severity` ва `company`-ро мехонад.
// Ҳар калиди дигар (масалан бозаи сана) хомӯшона нодида гирифта мешавад ва
// оператор фикр мекард, ки филтр кор кард — рӯйхати ноқис бошад ба хулосаи
// нодуруст дар таҳқиқи ҳодиса мебурд. Аз ин рӯ форма маҳз ҳамон серо дорад.
//
// *** ЧАРО САҲИФАБАНДӢ ИЛОВА ШУД ***
// То ин мавҷ саҳифа `page_size: 50` -и САХТ навишташуда мефиристод ва ҳеҷ
// идоракунандаи саҳифа надошт. Backend бошад пагинатсияи пурра дорад
// (`DefaultPageNumberPagination`) ва `count` -ро мефиристад. Натиҷа: сатри
// 51-ум ва баъдӣ ХОМӮШОНА партофта мешуданд. Дар журнали аудит ин камбудии
// намоиш нест — он ба хулосаи «чунин рӯйдод набуд» мебарад, дар ҳоле ки
// рӯйдод буд ва танҳо аз тирезаи 50-сатра берун монд.
//
// *** ЧАРО СУТУНИ «АМАЛ» ДИГАР РАМЗИ ХОМ НЕСТ ***
// Пештар ин ҷо навишта шуда буд, ки рамз хом мемонад. Ду сабаб оварда шуда
// буд ва ҳарду он вақт ДУРУСТ буданд:
//   1. луғати амалҳо КУШОДА аст (ин endpoint ҳамаи доменҳоро мебарорад) ва
//      луғати НОПУРРА бадтар аз набудани он мебуд — як қисми сатрҳо тарҷума
//      мешуданд, қисми дигар не;
//   2. филтр мутобиқати ДАҚИҚ мекунад ва матни тарҷумашуда бо қимате, ки ба
//      майдон даровардан лозим буд, рост намеомад.
// Ҳарду сабаб ҳоло баста шудаанд. Якум — `auditActionLabel` fallback-и
// сеқабата дорад (ибораи пурра → «объект + феъл» → шакли инсонии код), пас
// ҳолати «як қисми сатрҳо бе тарҷума» вуҷуд НАДОРАД. Дуюм — майдони матн ба
// интихобкунанда табдил ёфт ва `value` коди КАНОНИКӢ мемонад; корбар дигар
// чизе намедарорад. Рамзи дақиқ дар `title`-и катак мемонад — оператори
// тафтишот бояд онро нусхабардорӣ карда тавонад.
//
// ҲЕҶ export-и иловагӣ дар ин файл набошад (дарси Phase 8).

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import {
  auditActionLabel,
  auditModuleName,
  formatDateTime,
  platformStatusLabel,
} from "@buildhub/i18n";
import type { AuditActionOption, PlatformAuditEvent } from "@buildhub/types";
import { usePlatformAuth } from "../../auth";
import { orDash } from "../../components/platformValue";
import { platformErrorKey } from "../../errors";
import { useCompanyDirectory } from "../../features/companyDirectory";
import {
  PlatformEmptyView,
  PlatformPageHeader,
  PlatformPager,
  PlatformStatusPlate,
  PlatformTechnicalId,
} from "../../features/pageStates";
import {
  PLATFORM_PAGE_SIZE,
  hasActiveFilters,
  useUrlFilters,
} from "../../features/urlFilters";
import { useLocale } from "../../locale";

const SEVERITIES = ["info", "notice", "warning", "critical"] as const;

function AuditTable(): React.ReactElement {
  const { locale, t } = useLocale();
  const { client } = usePlatformAuth();
  const { query, params, page, setParam, reset, goToPage } = useUrlFilters("/audit");
  const directory = useCompanyDirectory();

  const [rows, setRows] = useState<PlatformAuditEvent[]>([]);
  const [actions, setActions] = useState<AuditActionOption[]>([]);
  // `null` = сервер ҷавоб надод. Ниг. `PlatformPager`: «0» ҳангоми хато
  // ДАЪВО буд, дар ҳоле ки ҳақиқат «намедонам» аст.
  const [count, setCount] = useState<number | null>(0);
  const [loading, setLoading] = useState(true);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const action = params.get("action") ?? "";
  const severity = params.get("severity") ?? "";
  const company = params.get("company") ?? "";

  /** Фарқи «холӣ» аз «филтр ҳамаро бурид» — `page` ҳисоб намешавад. */
  const filtered = hasActiveFilters(params);

  const filters = useMemo(
    () => ({
      action: action === "" ? undefined : action,
      severity: severity === "" ? undefined : severity,
      company: company === "" ? undefined : company,
      page,
      page_size: PLATFORM_PAGE_SIZE,
    }),
    [action, company, page, severity]
  );

  // Каталоги филтр ЯК бор бор мешавад ва ба филтрҳо вобаста НЕСТ.
  //
  // Хатои он саҳифаро НАМЕКУШАД: журнал худаш кор мекунад ва интихобкунандаи
  // холӣ аз ҷадвали вайрон беҳтар аст. Қимати ҷории филтр ҳамоно дар рӯйхат
  // мемонад (ниг. `actionOptions`), пас истиноди мустақим кор мекунад.
  useEffect(() => {
    let cancelled = false;
    void client.platform.audit
      .actions()
      .then((data) => {
        if (!cancelled) setActions(data);
      })
      .catch(() => {
        if (!cancelled) setActions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setErrorKey(null);
      try {
        const data = await client.platform.audit.list(filters);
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

  // Қимати ҶОРӢ ҳатман дар рӯйхат мемонад — ҳатто агар каталог онро надиҳад
  // (истиноди мустақим, коди кӯҳна, ё каталог бор нашуд). Бе ин сатр `<select>`
  // қимати ношиносро НАДИДА мегирифт ва браузер ба банди аввал мепарид: филтри
  // оператор хомӯшона гум мешуд, дар ҳоле ки URL ҳанӯз онро дошт.
  const actionOptions = useMemo(() => {
    if (action === "" || actions.some((option) => option.code === action)) return actions;
    return [
      ...actions,
      {
        code: action,
        label_key: `audit.action.${action}`,
        object_key: "",
        verb_key: "",
        module: "unknown",
        module_label_key: "audit.module.unknown",
        known: false,
        count: 0,
      } satisfies AuditActionOption,
    ];
  }, [actions, action]);

  // Гурӯҳбандӣ бо тартиби ОМАДАНИ сарҳад: backend модулҳоро бо тартиби
  // маънодор мефиристад (аз дастрасӣ ба доменҳои корӣ), на бо алифбо.
  const actionGroups = useMemo(() => {
    const groups: { module: string; options: AuditActionOption[] }[] = [];
    for (const option of actionOptions) {
      const last = groups[groups.length - 1];
      if (last && last.module === option.module) last.options.push(option);
      else groups.push({ module: option.module, options: [option] });
    }
    return groups;
  }, [actionOptions]);

  /**
   * Номи ширкат ё нишонаи ҳақиқати ҷорӣ.
   *
   * СЕ ҳолати ҶУДО: рӯйдод ба ҳеҷ ширкат тааллуқ надорад (`null` — ҳолати
   * МУНТАЗИРИ ин endpoint, зеро он маҳз рӯйдодҳои `company IS NULL`-ро низ
   * мебарорад); ном ёфт шуд; ва ID ҳаст, вале дар феҳрист нест (ширкати
   * ҳазфшуда ё феҳристи нопурра) — он гоҳ рамзи ПУРРАИ техникӣ нишон дода
   * мешавад, на порчаи «414d0c50…», ки на ном аст ва на қобили нусхабардорӣ.
   */
  const companyCell = useCallback(
    (id: string | null): React.ReactElement => {
      if (id === null) return <span>{t("platform.audit.noCompany")}</span>;
      const name = directory.nameOf(id);
      if (name !== null) return <span>{name}</span>;
      return <PlatformTechnicalId value={id} label={t("platform.common.technicalId")} />;
    },
    [directory, t]
  );

  return (
    <section>
      <PlatformPageHeader title={t("platform.audit.title")} subtitle={t("platform.audit.subtitle")} />

      <div className="filters">
        <div className="field">
          <label htmlFor="audit-action">{t("platform.audit.filter.action")}</label>
          {/*
            Интихобкунанда ба ҷои майдони матнӣ.

            Майдони матнӣ ду мушкил дошт. Якум — `?action=` мутобиқати ДАҚИҚ ва
            ҲАРФҲАССОС мекунад: `crm_contact` (бе феъл) ва `CRM_CONTACT.CREATED`
            ҳарду `count=0` медоданд ва ҳеҷ паём набуд, яъне оператор рӯйхати
            холиро ҳамчун «чунин рӯйдод набуд» мехонд. Дуюм — он `defaultValue`
            + `onBlur` буд, зеро ҳар ҳарфи навишташуда як дархости
            `platform_read` мехӯрд. Интихобкунанда ҳарду мушкилро якбора
            мебандад: як рӯйдоди `change` ба як дархост, ва қимат ҳамеша дуруст.

            `value` коди КАНОНИКӢ мемонад — танҳо матни намоиш тарҷума мешавад.
          */}
          <select
            id="audit-action"
            value={action}
            onChange={(event) => setParam("action", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {actionGroups.map((group) => (
              <optgroup key={group.module} label={auditModuleName(locale, group.module)}>
                {group.options.map((option) => (
                  <option key={option.code} value={option.code}>
                    {auditActionLabel(locale, option.code)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="audit-severity">{t("platform.audit.filter.severity")}</label>
          <select
            id="audit-severity"
            value={severity}
            onChange={(event) => setParam("severity", event.target.value)}
          >
            <option value="">{t("platform.common.all")}</option>
            {SEVERITIES.map((code) => (
              <option key={code} value={code}>
                {platformStatusLabel(locale, "auditSeverity", code)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="audit-company">{t("platform.audit.filter.company")}</label>
          {/*
            Интихобгар ба ҷои майдони UUID.

            Пештар оператор маҷбур буд рамзи 36-ҳарфаро аз саҳифаи дигар
            нусхабардорӣ карда, ДАСТӢ ин ҷо гузорад — як хатои ҳарф филтри
            «холӣ» медод ва ҳеҷ паём набуд. Феҳрист аз ҳамон
            `GET /platform/companies/` меояд, ки дарвозаи он
            `platform.company_view` аст — ҳақи ҳар СЕ нақши платформа.

            Агар феҳрист бор нашавад (масалан 403-и ғайримунтазир), майдони
            матнӣ бармегардад: рӯйхати ширкатҳо ороиши намоиш аст ва набудани
            он набояд филтрро УМУМАН аз даст диҳад.
          */}
          {directory.unavailable ? (
            <>
              <input
                id="audit-company"
                type="text"
                key={`company-${query}`}
                defaultValue={company}
                onBlur={(event) => setParam("company", event.target.value.trim())}
              />
              <span className="muted">{t("platform.common.company.directoryUnavailable")}</span>
            </>
          ) : (
            <select
              id="audit-company"
              value={company}
              disabled={directory.loading}
              onChange={(event) => setParam("company", event.target.value)}
            >
              <option value="">{t("platform.common.all")}</option>
              {directory.companies.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <button type="button" onClick={reset}>
          {t("platform.common.action.reset")}
        </button>
      </div>

      {errorKey !== null ? (
        <p className="error" role="alert">
          {t(errorKey)}
        </p>
      ) : null}

      {loading ? <p className="muted">{t("platform.common.loading")}</p> : null}

      {!loading && rows.length === 0 && errorKey === null ? (
        <PlatformEmptyView filtered={filtered} t={t} />
      ) : null}

      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t("platform.audit.column.occurredAt")}</th>
                <th>{t("platform.audit.column.action")}</th>
                <th>{t("platform.audit.column.severity")}</th>
                <th>{t("platform.audit.column.source")}</th>
                <th>{t("platform.audit.column.company")}</th>
                <th>{t("platform.audit.column.actor")}</th>
                <th>{t("platform.audit.column.entity")}</th>
                <th>{t("platform.audit.column.reason")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td data-label={t("platform.audit.column.occurredAt")}>
                    {formatDateTime(locale, row.occurred_at)}
                  </td>
                  <td data-label={t("platform.audit.column.action")} title={row.action}>
                    {auditActionLabel(locale, row.action)}
                  </td>
                  <td data-label={t("platform.audit.column.severity")}>
                    <PlatformStatusPlate code={row.severity}>
                      {platformStatusLabel(locale, "auditSeverity", row.severity)}
                    </PlatformStatusPlate>
                  </td>
                  <td data-label={t("platform.audit.column.source")}>
                    {platformStatusLabel(locale, "auditSource", row.source)}
                  </td>
                  <td data-label={t("platform.audit.column.company")}>
                    {companyCell(row.company_id)}
                  </td>
                  {/*
                    Иҷрокунанда ба ном табдил дода НАМЕШАВАД ва ин қарори
                    ошкор аст. Ченкунии зинда нишон дод, ки дар ин рӯйхат
                    иҷрокунандагон на танҳо операторони платформа, балки
                    корбарони ОДДИИ ширкатҳо низ ҳастанд (рӯйдодҳои
                    `auth.login`). Ягона феҳристи глобалӣ дар backend
                    `/platform/members/` мебошад ва он ТАНҲО узвияти платформаро
                    дорад — яъне барои қисми зиёди сатрҳо ҷавоб намедиҳад, ва
                    дарвозаи он `platform.company_manage` аст, ки танҳо
                    `super_admin` дорад. Ҷадвале, ки як қисми сатрҳоро бо ном
                    ва қисми дигарро бо рамз нишон медиҳад, аз ҷадвали яксон
                    БАДТАР аст. Аз ин рӯ рамзи ПУРРАИ техникӣ чоп мешавад.
                  */}
                  <td data-label={t("platform.audit.column.actor")}>
                    <PlatformTechnicalId
                      value={row.actor_id}
                      label={t("platform.common.technicalId")}
                    />
                  </td>
                  <td data-label={t("platform.audit.column.entity")}>
                    {orDash(row.entity_label === "" ? row.entity_type : row.entity_label)}
                  </td>
                  <td data-label={t("platform.audit.column.reason")}>{orDash(row.reason)}</td>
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

export default function AuditPage(): React.ReactElement {
  // `useSearchParams()` дар саҳифаи пешрендершаванда ҳатман дар дохили
  // `Suspense` бошад — вагарна `next build` меафтад ва `tsc` инро НАМЕБИНАД
  // (дарси Phase 8/9). `fallback` матни тарҷумашуда надорад: `useLocale()`
  // дар дохили сарҳад ҳанӯз дастрас нест.
  return (
    <Suspense fallback={null}>
      <AuditTable />
    </Suspense>
  );
}
