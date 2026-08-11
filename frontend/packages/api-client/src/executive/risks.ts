// Феҳристи ХАВФ (Phase 10.5) — луғати категория, CRUD-и хавф, баҳогузорӣ,
// гузариш, чораҳо, таърих ва матритсаи 5×5.
//
// Роҳҳо: `router.register("risk-categories", …)`, `router.register("risks", …)`
// ва роҳи СОБИТи `risk-matrix/` (он дар `urls.py` ПЕШ аз `router.urls`
// меистад — вале мизоҷ ҳамеша роҳи ПУРРАро мефиристад ва ба тартиб вобаста
// нест).
//
// Хониш `executive.view`, навиштан `executive.manage_risks`.
//
// *** ЧАРО ИН ҶО ҲЕҶ ҶОЙ `exposure`/`level`/`status` ФИРИСТОДА НАМЕШАВАД ***
// Ҳар се СЕРВЕРианд: `exposure = probability × impact`, `level` аз остона ва
// `status` танҳо аз `transition/`. Типҳои `@buildhub/types` онҳоро дар бадани
// навишт УМУМАН надоранд, бинобар ин хатои «фиристодани майдони ҳисобшуда»
// дар вақти компилятсия ошкор мешавад, на дар вақти иҷро.

import type {
  ExecutiveRisk,
  ExecutiveRiskAssessBody,
  ExecutiveRiskAssessment,
  ExecutiveRiskCategory,
  ExecutiveRiskCategoryFilters,
  ExecutiveRiskCategoryWriteBody,
  ExecutiveRiskFilters,
  ExecutiveRiskMatrix,
  ExecutiveRiskMatrixParams,
  ExecutiveRiskMitigation,
  ExecutiveRiskMitigationWriteBody,
  ExecutiveRiskReview,
  ExecutiveRiskStatusHistory,
  ExecutiveRiskTransitionBody,
  ExecutiveRiskWriteBody,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import { EXECUTIVE_ROOT, type ExecutiveHttp } from "./http";

const CATEGORIES = `${EXECUTIVE_ROOT}risk-categories/`;
const RISKS = `${EXECUTIVE_ROOT}risks/`;
const MATRIX = `${EXECUTIVE_ROOT}risk-matrix/`;

export function createExecutiveRiskCategoriesApi(http: ExecutiveHttp) {
  return {
    /**
     * `GET /executive/risk-categories/`.
     *
     * Backend ҳангоми ҳар `list` луғати системавиро LAZILY seed мекунад —
     * ширкати нав ҳеҷ гоҳ экрани холии «категория нест»-ро намебинад.
     */
    list: (params?: ExecutiveRiskCategoryFilters) =>
      http.getList<ExecutiveRiskCategory>(CATEGORIES, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveRiskCategory>(`${CATEGORIES}${id}/`),

    create: (body: ExecutiveRiskCategoryWriteBody) =>
      http.post<ExecutiveRiskCategory>(CATEGORIES, body),

    update: (
      id: UUID,
      body: Partial<ExecutiveRiskCategoryWriteBody>,
      expectedVersion: number
    ) =>
      http.patch<ExecutiveRiskCategory>(
        `${CATEGORIES}${id}/`,
        http.withVersion(body, expectedVersion)
      ),

    /** `DELETE …/{id}/` — 204. Категорияи системавӣ ё бо хавфҳо → 409/422. */
    remove: (id: UUID) => http.del(`${CATEGORIES}${id}/`),
  };
}

export type ExecutiveRiskCategoriesApi = ReturnType<typeof createExecutiveRiskCategoriesApi>;

export function createExecutiveRisksApi(http: ExecutiveHttp) {
  return {
    list: (params?: ExecutiveRiskFilters) =>
      http.getList<ExecutiveRisk>(RISKS, params as QueryParams | undefined),

    retrieve: (id: UUID) => http.get<ExecutiveRisk>(`${RISKS}${id}/`),

    create: (body: ExecutiveRiskWriteBody) => http.post<ExecutiveRisk>(RISKS, body),

    /**
     * `PATCH /executive/risks/{id}/`.
     *
     * `probability`/`impact` аз ин роҳ низ мегузаранд, вале backend онҳоро ба
     * `assess_risk` мебарад — яъне ҳар тағйири баҳо сатри баҳогузорӣ ва
     * бознигарии ХУДРО мегирад (§56). Ин ҷо ҳеҷ мантиқи иловагӣ нест.
     */
    update: (id: UUID, body: Partial<ExecutiveRiskWriteBody>, expectedVersion: number) =>
      http.patch<ExecutiveRisk>(`${RISKS}${id}/`, http.withVersion(body, expectedVersion)),

    /** `DELETE /executive/risks/{id}/` — ҳазфи НАРМ (204). */
    remove: (id: UUID) => http.del(`${RISKS}${id}/`),

    /** `POST …/{id}/assess/` — `exposure` ва `level` СЕРВЕРӢ ҳисоб мешаванд. */
    assess: (id: UUID, body: ExecutiveRiskAssessBody) =>
      http.post<ExecutiveRisk>(`${RISKS}${id}/assess/`, body),

    /**
     * `POST …/{id}/transition/` (§110).
     *
     * `expectedVersion` ҲАТМИСТ: `views_risk.transition` онро мехонад ва бе
     * он ду роҳбар як хавфро ҳамзамон ба ду ҳолати гуногун мебурданд.
     */
    transition: (id: UUID, body: ExecutiveRiskTransitionBody, expectedVersion: number) =>
      http.post<ExecutiveRisk>(
        `${RISKS}${id}/transition/`,
        http.withVersion(body, expectedVersion)
      ),

    /** `GET …/{id}/mitigations/`. */
    mitigations: (id: UUID) =>
      http.get<ExecutiveRiskMitigation[]>(`${RISKS}${id}/mitigations/`),

    /** `POST …/{id}/mitigations/` — 201. */
    createMitigation: (id: UUID, body: ExecutiveRiskMitigationWriteBody) =>
      http.post<ExecutiveRiskMitigation>(`${RISKS}${id}/mitigations/`, body),

    /** `PATCH …/{id}/mitigations/{mitigationId}/`. */
    updateMitigation: (
      id: UUID,
      mitigationId: UUID,
      body: Partial<ExecutiveRiskMitigationWriteBody>,
      expectedVersion: number
    ) =>
      http.patch<ExecutiveRiskMitigation>(
        `${RISKS}${id}/mitigations/${mitigationId}/`,
        http.withVersion(body, expectedVersion)
      ),

    /** `DELETE …/{id}/mitigations/{mitigationId}/` — 204. */
    removeMitigation: (id: UUID, mitigationId: UUID) =>
      http.del(`${RISKS}${id}/mitigations/${mitigationId}/`),

    /** `GET …/{id}/reviews/` — бознигариҳои даврӣ (§56). */
    reviews: (id: UUID) => http.get<ExecutiveRiskReview[]>(`${RISKS}${id}/reviews/`),

    /** `GET …/{id}/assessments/` — таърихи баҳогузорӣ. */
    assessments: (id: UUID) => http.get<ExecutiveRiskAssessment[]>(`${RISKS}${id}/assessments/`),

    /** `GET …/{id}/history/` — таърихи гузариши ҳолат (append-only). */
    history: (id: UUID) => http.get<ExecutiveRiskStatusHistory[]>(`${RISKS}${id}/history/`),

    /**
     * `POST /executive/risks/suggest/` — хавфҳои системавӣ (§53, §54).
     *
     * ИДЕМПОТЕНТӢ: даъвати такрорӣ хавфи дуюм намесозад. Ҷавоб рӯйхати
     * хавфҳои НАВСОХТАШУДА аст (метавонад холӣ бошад — ва ин муваффақият
     * аст, на хато).
     */
    suggest: () => http.post<ExecutiveRisk[]>(`${RISKS}suggest/`),

    /**
     * `GET /executive/risk-matrix/` (§58).
     *
     * Ҳамеша 25 хона бармегардад, ҳатто холӣ.
     */
    matrix: (params?: ExecutiveRiskMatrixParams) =>
      http.get<ExecutiveRiskMatrix>(MATRIX, params as QueryParams | undefined),
  };
}

export type ExecutiveRisksApi = ReturnType<typeof createExecutiveRisksApi>;
