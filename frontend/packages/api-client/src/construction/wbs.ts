// API-и WBS, ҷойгиршавӣ ва шаблон — `/construction/wbs|locations|templates/`.
//
// Конвенсия дар `./http` ҳуҷҷатнок шудааст.
//
// *** ЧАРО `create` ДАР `/construction/wbs/` НЕСТ ***
// Гиреҳи нав ҳамеша ба ЯК лоиҳа тааллуқ дорад ва backend лоиҳаро аз URL
// мегирад, на аз бадан (`WbsNodeCreateSerializer` майдони `project` умуман
// надорад). Барои ҳамин сохтан танҳо аз `projects/{id}/wbs/` меравад —
// ду манбаи лоиҳа ихтилоф месохт.

import type {
  ConstructionLocation,
  ConstructionLocationCreateBody,
  ConstructionLocationFilters,
  Paginated,
  ProjectWbsFilters,
  UUID,
  WbsArchiveBody,
  WbsMoveBody,
  WbsNode,
  WbsNodeCreateBody,
  WbsNodeFilters,
  WbsNodeUpdateBody,
  WbsReorderBody,
  WbsStatusChangeBody,
  WbsTemplate,
  WbsTemplateApplyBody,
  WbsTemplateApplyResult,
  WbsTemplateDetail,
  WbsTemplateFilters,
} from "@buildhub/types";
import { CONSTRUCTION_ROOT, projectPath, type ConstructionHttp } from "./http";

const NODES = `${CONSTRUCTION_ROOT}wbs/`;
const LOCATIONS = `${CONSTRUCTION_ROOT}locations/`;
const TEMPLATES = `${CONSTRUCTION_ROOT}templates/`;

export function createConstructionWbsApi(http: ConstructionHttp) {
  return {
    /** Гиреҳҳои ҳамаи лоиҳаҳо; бойгонӣ бе `include_archived` намоён намешавад. */
    list(params?: WbsNodeFilters): Promise<Paginated<WbsNode>> {
      return http.getList<WbsNode>(NODES, { ...params });
    },

    get(id: UUID): Promise<WbsNode> {
      return http.get<WbsNode>(`${NODES}${id}/`);
    },

    /**
     * Дарахти ЯК лоиҳа.
     *
     * `parent: "null"` — САТРи «null»: view маҳз ҳамин сатрро месанҷад, то
     * «танҳо решаҳо»-ро аз «филтр гузошта нашуд» ҷудо кунад.
     */
    listForProject(projectId: UUID, params?: ProjectWbsFilters): Promise<Paginated<WbsNode>> {
      return http.getList<WbsNode>(projectPath(projectId, "wbs/"), { ...params });
    },

    /** Гиреҳи нав дар дохили лоиҳа. */
    create(projectId: UUID, body: WbsNodeCreateBody): Promise<WbsNode> {
      return http.post<WbsNode>(projectPath(projectId, "wbs/"), body);
    },

    /**
     * PATCH-и атрибутҳо.
     *
     * `parent` ва `status` дар ин ҷо НЕСТанд — барои онҳо `move`/`changeStatus`.
     */
    update(id: UUID, body: WbsNodeUpdateBody, expectedVersion: number): Promise<WbsNode> {
      return http.patch<WbsNode>(`${NODES}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Кӯчонидан; `new_parent: null` = решаи лоиҳа. */
    move(id: UUID, body: WbsMoveBody, expectedVersion: number): Promise<WbsNode> {
      return http.post<WbsNode>(`${NODES}${id}/move/`, http.withVersion(body, expectedVersion));
    },

    /** Ивази ҳолат — роҳи `status/` (на `change-status/`, ниг. `views_wbs`). */
    changeStatus(id: UUID, body: WbsStatusChangeBody, expectedVersion: number): Promise<WbsNode> {
      return http.post<WbsNode>(`${NODES}${id}/status/`, http.withVersion(body, expectedVersion));
    },

    archive(id: UUID, body: WbsArchiveBody, expectedVersion: number): Promise<WbsNode> {
      return http.post<WbsNode>(`${NODES}${id}/archive/`, http.withVersion(body, expectedVersion));
    },

    /**
     * Тартиби фарзандони як волид.
     *
     * `ordered_ids` бояд МАҲЗ ҳамаи фарзандони ҷорӣ бошад; ҷавоб рӯйхати
     * НАВи тартибдодашуда аст, на саҳифа.
     */
    reorder(projectId: UUID, body: WbsReorderBody): Promise<WbsNode[]> {
      return http.post<WbsNode[]>(projectPath(projectId, "wbs/reorder/"), body);
    },
  };
}

export function createConstructionLocationsApi(http: ConstructionHttp) {
  return {
    list(params?: ConstructionLocationFilters): Promise<Paginated<ConstructionLocation>> {
      return http.getList<ConstructionLocation>(LOCATIONS, { ...params });
    },

    get(id: UUID): Promise<ConstructionLocation> {
      return http.get<ConstructionLocation>(`${LOCATIONS}${id}/`);
    },

    /**
     * Ҷойгиршавии нав — амал ИДЕМПОТЕНТ аст.
     *
     * Ҳамон занҷир (лоиҳа+бино+ошёна+…) сатри мавҷударо бармегардонад, на
     * дубликат: ҷойгиршавӣ калиди табиӣ дорад ва такрори он ҳисоби пешрафтро
     * дучанд мекард.
     */
    create(body: ConstructionLocationCreateBody): Promise<ConstructionLocation> {
      return http.post<ConstructionLocation>(LOCATIONS, body);
    },
  };
}

export function createConstructionTemplatesApi(http: ConstructionHttp) {
  return {
    list(params?: WbsTemplateFilters): Promise<Paginated<WbsTemplate>> {
      return http.getList<WbsTemplate>(TEMPLATES, { ...params });
    },

    /** Шаблон бо ҳамаи гиреҳҳояш (`WbsTemplateDetailSerializer`). */
    get(id: UUID): Promise<WbsTemplateDetail> {
      return http.get<WbsTemplateDetail>(`${TEMPLATES}${id}/`);
    },

    /**
     * Татбиқи шаблон ба лоиҳа.
     *
     * `expected_version` НЕСТ ва ин қасдан аст: амал сатри мавҷударо тағйир
     * намедиҳад, балки гиреҳҳои НАВ месозад. Ҳимоя аз такрор бо
     * `idempotency_key` меравад, на бо optimistic locking.
     *
     * Backend пешфарз `dry_run=true` дорад — барои татбиқи ВОҚЕӢ онро ошкоро
     * `false` гузоред.
     */
    apply(id: UUID, body: WbsTemplateApplyBody): Promise<WbsTemplateApplyResult> {
      return http.post<WbsTemplateApplyResult>(`${TEMPLATES}${id}/apply/`, body);
    },
  };
}

export type ConstructionWbsApi = ReturnType<typeof createConstructionWbsApi>;
export type ConstructionLocationsApi = ReturnType<typeof createConstructionLocationsApi>;
export type ConstructionTemplatesApi = ReturnType<typeof createConstructionTemplatesApi>;
