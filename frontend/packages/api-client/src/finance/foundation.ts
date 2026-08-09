// API-и пойдевори молия (Phase 7.1) — `settings/`, `cost-categories/`,
// `cost-codes/`, `cost-centers/`, `periods/`.

import type {
  CostCategory,
  CostCategoryFilters,
  CostCategoryWriteBody,
  CostCenter,
  CostCenterCreateBody,
  CostCenterFilters,
  CostCenterUpdateBody,
  CostCode,
  CostCodeArchiveBody,
  CostCodeCreateBody,
  CostCodeFilters,
  CostCodeMoveBody,
  CostCodeTreeNode,
  CostCodeUpdateBody,
  FinanceSettings,
  FinanceSettingsUpdateBody,
  FinancialPeriod,
  FinancialPeriodActionBody,
  FinancialPeriodCreateBody,
  FinancialPeriodFilters,
  Paginated,
  UUID,
} from "@buildhub/types";
import { FINANCE_ROOT, type FinanceHttp } from "./http";

const SETTINGS = `${FINANCE_ROOT}settings/`;
const COST_CATEGORIES = `${FINANCE_ROOT}cost-categories/`;
const COST_CODES = `${FINANCE_ROOT}cost-codes/`;
const COST_CENTERS = `${FINANCE_ROOT}cost-centers/`;
const PERIODS = `${FINANCE_ROOT}periods/`;

export function createFinanceSettingsApi(http: FinanceHttp) {
  return {
    /**
     * `GET settings/` singleton-и ширкатро БЕ рӯйхат бармегардонад
     * (`list` дар backend override шудааст) ва дар аввалин хониш онро
     * lazily месозад.
     */
    get(): Promise<FinanceSettings> {
      return http.get<FinanceSettings>(SETTINGS);
    },

    /** `PATCH settings/{id}/` — версия ҳатмист (`InventoryViewSetMixin`). */
    update(
      id: UUID,
      body: FinanceSettingsUpdateBody,
      expectedVersion: number
    ): Promise<FinanceSettings> {
      return http.patch<FinanceSettings>(
        `${SETTINGS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export function createCostCategoriesApi(http: FinanceHttp) {
  return {
    list(params?: CostCategoryFilters): Promise<Paginated<CostCategory>> {
      return http.getList<CostCategory>(COST_CATEGORIES, { ...params });
    },

    get(id: UUID): Promise<CostCategory> {
      return http.get<CostCategory>(`${COST_CATEGORIES}${id}/`);
    },

    create(body: CostCategoryWriteBody): Promise<CostCategory> {
      return http.post<CostCategory>(COST_CATEGORIES, body);
    },

    update(
      id: UUID,
      body: CostCategoryWriteBody,
      expectedVersion: number
    ): Promise<CostCategory> {
      return http.patch<CostCategory>(
        `${COST_CATEGORIES}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Soft-delete бо версияи ҳатмӣ дар БАДАН (ниг. `FinanceHttp.del`). */
    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${COST_CATEGORIES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCostCodesApi(http: FinanceHttp) {
  return {
    list(params?: CostCodeFilters): Promise<Paginated<CostCode>> {
      return http.getList<CostCode>(COST_CODES, { ...params });
    },

    get(id: UUID): Promise<CostCode> {
      return http.get<CostCode>(`${COST_CODES}${id}/`);
    },

    /**
     * Дарахти ПУРРА — БЕ саҳифабандӣ (сохтори иерархӣ бурида маъно надорад).
     *
     * `depth`/`path` дар ҳар гиреҳ ҳисоби СЕРВЕРанд; frontend онҳоро ҳеҷ гоҳ
     * худаш намесозад.
     */
    tree(): Promise<CostCodeTreeNode[]> {
      return http.get<CostCodeTreeNode[]>(`${COST_CODES}tree/`);
    },

    create(body: CostCodeCreateBody): Promise<CostCode> {
      return http.post<CostCode>(COST_CODES, body);
    },

    /** `parent` ин ҷо ҚАБУЛ НАМЕШАВАД — кӯчонидан амали `move` дорад. */
    update(id: UUID, body: CostCodeUpdateBody, expectedVersion: number): Promise<CostCode> {
      return http.patch<CostCode>(`${COST_CODES}${id}/`, http.withVersion(body, expectedVersion));
    },

    /**
     * Кӯчонидани зердарахт (`parent: null` = ба реша).
     *
     * Амали ҷудогона аст, зеро он `path`/`depth`-и ҲАМАИ наслонро аз нав
     * менависад ва умқи `MAX_COST_CODE_DEPTH`-ро месанҷад — `PATCH`-и оддӣ
     * дарахти беинвариант месохт (`cost_code_cycle`).
     */
    move(id: UUID, body: CostCodeMoveBody, expectedVersion: number): Promise<CostCode> {
      return http.post<CostCode>(
        `${COST_CODES}${id}/move/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /** Бойгонӣ — ЯГОНА роҳи «хориҷ кардани» код (ҳазфи ҷисмонӣ нест). */
    archive(id: UUID, body: CostCodeArchiveBody, expectedVersion: number): Promise<CostCode> {
      return http.post<CostCode>(
        `${COST_CODES}${id}/archive/`,
        http.withVersion(body, expectedVersion)
      );
    },

    restore(id: UUID, body: CostCodeArchiveBody, expectedVersion: number): Promise<CostCode> {
      return http.post<CostCode>(
        `${COST_CODES}${id}/restore/`,
        http.withVersion(body, expectedVersion)
      );
    },

    remove(id: UUID, expectedVersion: number): Promise<void> {
      return http.del(`${COST_CODES}${id}/`, http.withVersion({}, expectedVersion));
    },
  };
}

export function createCostCentersApi(http: FinanceHttp) {
  return {
    list(params?: CostCenterFilters): Promise<Paginated<CostCenter>> {
      return http.getList<CostCenter>(COST_CENTERS, { ...params });
    },

    get(id: UUID): Promise<CostCenter> {
      return http.get<CostCenter>(`${COST_CENTERS}${id}/`);
    },

    /** Маҳз ЯК ҳадаф мувофиқи `kind` пур шавад — вагарна 422 аз service. */
    create(body: CostCenterCreateBody): Promise<CostCenter> {
      return http.post<CostCenter>(COST_CENTERS, body);
    },

    /** Танҳо `label`/`is_active`: ҳадаф пас аз сохтан ТАҒЙИРНОПАЗИР аст. */
    update(id: UUID, body: CostCenterUpdateBody, expectedVersion: number): Promise<CostCenter> {
      return http.patch<CostCenter>(
        `${COST_CENTERS}${id}/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // `remove` ҚАСДАН НЕСТ: `CostCenterViewSet.http_method_names` "delete"
    // надорад. Маркази хароҷот дар ҳуҷҷатҳои таърихӣ истинод шудааст ва
    // ҳазфи он ҷамъбасти солҳои гузаштаро ятим мекард — «хориҷ кардан»
    // тавассути `is_active: false` меравад.
  };
}

export function createFinancialPeriodsApi(http: FinanceHttp) {
  return {
    list(params?: FinancialPeriodFilters): Promise<Paginated<FinancialPeriod>> {
      return http.getList<FinancialPeriod>(PERIODS, { ...params });
    },

    get(id: UUID): Promise<FinancialPeriod> {
      return http.get<FinancialPeriod>(`${PERIODS}${id}/`);
    },

    /** Давраи нав ҳамеша `open` аст — `status` дода намешавад. */
    create(body: FinancialPeriodCreateBody): Promise<FinancialPeriod> {
      return http.post<FinancialPeriod>(PERIODS, body);
    },

    /** Бастани КОРӢ — бо `reopen` бармегардад. */
    close(
      id: UUID,
      body: FinancialPeriodActionBody,
      expectedVersion: number
    ): Promise<FinancialPeriod> {
      return http.post<FinancialPeriod>(
        `${PERIODS}${id}/close/`,
        http.withVersion(body, expectedVersion)
      );
    },

    reopen(
      id: UUID,
      body: FinancialPeriodActionBody,
      expectedVersion: number
    ): Promise<FinancialPeriod> {
      return http.post<FinancialPeriod>(
        `${PERIODS}${id}/reopen/`,
        http.withVersion(body, expectedVersion)
      );
    },

    /**
     * Бастани НИҲОӢ — БОЗГАШТ НАДОРАД.
     *
     * UI бояд тасдиқи алоҳида пурсад: пас аз `lock` ҳеҷ сабти ин давра
     * тағйир намеёбад ва ислоҳ танҳо дар давраи оянда ҳамчун сторно меравад.
     */
    lock(
      id: UUID,
      body: FinancialPeriodActionBody,
      expectedVersion: number
    ): Promise<FinancialPeriod> {
      return http.post<FinancialPeriod>(
        `${PERIODS}${id}/lock/`,
        http.withVersion(body, expectedVersion)
      );
    },

    // `update`/`remove` ҚАСДАН НЕСТАНД: `FinancialPeriodViewSet` танҳо
    // `get`/`post` дорад. Сол ва моҳ ШАХСИЯТи давраанд, ва ҳолат фақат аз
    // `close`/`reopen`/`lock` мегузарад — ҳазфи давра ҳамаи санҷишҳои
    // «оё ин сана кушода аст» -и ҳуҷҷатҳои гузаштаро бесадо мекушод.
  };
}

export type FinanceSettingsApi = ReturnType<typeof createFinanceSettingsApi>;
export type CostCategoriesApi = ReturnType<typeof createCostCategoriesApi>;
export type CostCodesApi = ReturnType<typeof createCostCodesApi>;
export type CostCentersApi = ReturnType<typeof createCostCentersApi>;
export type FinancialPeriodsApi = ReturnType<typeof createFinancialPeriodsApi>;
