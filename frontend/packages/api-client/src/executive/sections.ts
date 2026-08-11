// Бахшҳои аналитикии мизи корӣ (Phase 10.7 + 10.8).
//
// Роҳҳо АЙНАН аз `views_sections.EXECUTIVE_SECTION_URLPATTERNS` гирифта
// шудаанд: `dashboard/<code>/` барои ҳашт бахш.
//
// *** ЧАРО ҲАШТ МЕТОДИ НОМДОР, НА ЯК `section(code)` ***
// Ҳар бахш ТИПИ ҶУДО дорад (`ExecutiveSalesSection`, `ExecutiveFinanceSection`
// …). Як методи generic саҳифаро маҷбур мекард, ки натиҷаро худаш cast кунад
// — ва маҳз он ҷо «`crm` дар бахши молия» хомӯшона мегузашт. Методи номдор
// типро дар ҶОИ даъват мебандад.
//
// Методи generic ҳамоно ҳаст (`section`), вале он `ExecutiveSectionResponseMap`
// -ро мехонад ва ҳамон типи дурустро бармегардонад — он барои саҳифаҳое лозим
// аст, ки коди бахшро аз URL мегиранд.

import type {
  ExecutiveAnalyticsSection,
  ExecutiveConstructionSection,
  ExecutiveCustomersSection,
  ExecutiveFinanceSection,
  ExecutiveProcurementSection,
  ExecutiveQualitySection,
  ExecutiveQueryParams,
  ExecutiveSalesSection,
  ExecutiveSalesSectionParams,
  ExecutiveSectionResponseMap,
  ExecutiveWarehouseSection,
  ExecutiveWorkforceSection,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

/**
 * `ExecutiveQueryParams` (+ иловагиҳо) ҳамчун `QueryParams`-и мизоҷ.
 *
 * `interface`-и TS index signature-и ноошкор НАДОРАД, бинобар ин
 * `ExecutiveQueryParams` ба `Record<string, unknown>` мувофиқ намешавад —
 * ҳамон сабабе, ки `dashboard.ts` низ cast мекунад.
 */
function query(
  params?: ExecutiveQueryParams & ExecutiveSalesSectionParams
): QueryParams | undefined {
  return params as QueryParams | undefined;
}

/** Роҳи як бахш — ЯК ҷои сохтани сатр. */
function sectionPath(code: ExecutiveAnalyticsSection): string {
  return `${EXECUTIVE_ROOT}dashboard/${code}/`;
}

export function createExecutiveSectionsApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/dashboard/sales/` — §32, §33.
     *
     * `aging_days` ягона параметри иловагии тамоми ҳашт бахш аст (пешфарз 90,
     * ҳадди боло 1095). Қимати берун аз ҳудуд 422 мегирад — санҷиш дар
     * СЕРВЕР аст, на ин ҷо.
     */
    sales: (params?: ExecutiveQueryParams & ExecutiveSalesSectionParams) =>
      http.get<ExecutiveSalesSection>(sectionPath("sales"), query(params)),

    /** `GET /executive/dashboard/finance/` — §70, §71, §73. */
    finance: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveFinanceSection>(sectionPath("finance"), query(params)),

    /** `GET /executive/dashboard/construction/`. */
    construction: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveConstructionSection>(sectionPath("construction"), query(params)),

    /** `GET /executive/dashboard/procurement/`. */
    procurement: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveProcurementSection>(sectionPath("procurement"), query(params)),

    /** `GET /executive/dashboard/warehouse/`. */
    warehouse: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveWarehouseSection>(sectionPath("warehouse"), query(params)),

    /** `GET /executive/dashboard/workforce/` — ҳеҷ PII (§106). */
    workforce: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveWorkforceSection>(sectionPath("workforce"), query(params)),

    /** `GET /executive/dashboard/quality/`. */
    quality: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveQualitySection>(sectionPath("quality"), query(params)),

    /** `GET /executive/dashboard/customers/` — ҳеҷ PII (§106). */
    customers: (params?: ExecutiveQueryParams) =>
      http.get<ExecutiveCustomersSection>(sectionPath("customers"), query(params)),

    /**
     * Ҳамон ҳашт роҳ, вале бо коди ДИНАМИКӢ.
     *
     * Типи ҷавоб аз `ExecutiveSectionResponseMap` меояд, бинобар ин
     * `section("finance")` ҳамон `ExecutiveFinanceSection`-ро медиҳад ва ҳеҷ
     * cast лозим нест.
     */
    section: <TCode extends ExecutiveAnalyticsSection>(
      code: TCode,
      params?: ExecutiveQueryParams & ExecutiveSalesSectionParams
    ): Promise<ExecutiveSectionResponseMap[TCode]> =>
      http.get<ExecutiveSectionResponseMap[TCode]>(sectionPath(code), query(params)),
  };
}

export type ExecutiveSectionsApi = ReturnType<typeof createExecutiveSectionsApi>;
