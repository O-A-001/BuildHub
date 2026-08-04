// Доимиҳои бахши «нақша» (WBS, ҷадвал, marra, шаблон) — Phase 5.1/5.2.
//
// Ин ҷо ҳеҷ React ва ҳеҷ дархост нест: танҳо роҳҳо, кодҳои иҷозат ва
// пешфарзи филтрҳо. Ҳамон ҷудокунии `features/crm/*/constants.ts` —
// саҳифа ва тест ҳарду аз ЯК манбаъ мехонанд ва «роҳи нодуруст дар тест,
// роҳи дуруст дар саҳифа» имконнопазир мешавад.

import type { ConstructionFilterValues } from "../shared";

// --- роҳҳо -------------------------------------------------------------------
//
// *** ЧАРО ФУНКСИЯ ВА НА САТРИ ХОМ ***
// Дар Phase 4 сегменти собит (`filter-options`) дар як ҷо ҳамчун slug навишта
// шуда буд ва саҳифа 404 медод. Ҳар роҳи ин модул МАҲЗ як бор эълон мешавад ва
// ҳам саҳифа, ҳам breadcrumb, ҳам тест ҳамонро мехонанд.
export const constructionRoutes = {
  /** Реша — интихоби лоиҳа. */
  root: (): string => "/construction",
  /** Шаблонҳои WBS — берун аз лоиҳа зиндагӣ мекунанд. */
  templates: (): string => "/construction/templates",
  project: (projectId: string): string => `/construction/projects/${projectId}`,
  wbs: (projectId: string): string => `/construction/projects/${projectId}/wbs`,
  schedule: (projectId: string): string => `/construction/projects/${projectId}/schedule`,
  milestones: (projectId: string): string => `/construction/projects/${projectId}/milestones`,
} as const;

// --- иҷозатҳо ----------------------------------------------------------------
//
// МАНБАЪ: `backend/apps/construction/views_wbs.py` ва `views_schedule.py`
// (`required_permissions`). Ҳар калид маҳз ҳамон amali backend аст — агар
// frontend иҷозати «сабуктар»-ро месанҷид, тугма фаъол менамуд ва сервер 403
// медод; агар «вазнинтар»-ро — корбари ҳақдор тугмаро умуман намедид.
export const PLAN_PERMISSIONS = {
  /** `list`/`retrieve`-и ҳамаи роҳҳои нақша. */
  view: "construction.view",
  /** Сохтан, PATCH, кӯчонидан, тартиб, вобастагӣ, baseline, ивази ҳолати гиреҳ. */
  plan: "construction.plan",
  /** `milestones/{id}/change-status/` — маҳз `manage`, на `plan`. */
  manageMilestone: "construction.manage",
  /** Бойгонии гиреҳ ва ҳазфи сатри ҷадвал/marra. */
  archive: "construction.archive",
  /** `templates/{id}/apply/`. */
  templateManage: "construction.template_manage",
} as const;

// --- филтрҳо (дар URL) -------------------------------------------------------

/** Филтрҳои саҳифаи WBS. Ҳама сатр/булӣ — маҳз онҳо ба query string мераванд. */
export interface WbsFilterValues extends ConstructionFilterValues {
  /** Матни ҷустуҷӯ аз рӯи код ва ном (филтри МАҲАЛЛӢ — ниг. поён). */
  q: string;
  /** `""` = ҳама; вагарна яке аз `WBS_NODE_STATUSES`. */
  status: string;
  /** `""` = ҳама; вагарна яке аз `WBS_NODE_TYPES`. */
  node_type: string;
  /** Гиреҳҳои бойгонишударо низ нишон медиҳад (`_wants_archived`-и backend). */
  include_archived: boolean;
  /** `tree` ё `table` — намуди намоиш; §28 ҳарду талаб мекунад. */
  view: string;
}

// *** ЧАРО ҶУСТУҶӮ ВА ҲОЛАТ МАҲАЛЛӢ ФИЛТР МЕШАВАНД ***
// Дарахт бе ВОЛИДОНи гиреҳи ёфташуда маъно надорад: филтри серверӣ гиреҳи
// «1.2.3»-ро бе «1» ва «1.2» бармегардонад ва дар экран сатри бе реша пайдо
// мешавад. Барои ҳамин саҳифа ҳамаи гиреҳҳои лоиҳаро як бор мегирад
// (`page_size` калон) ва филтрро дар хотира татбиқ мекунад — ҳамроҳи занҷири
// волидон. `include_archived` бошад СЕРВЕРӢ аст, зеро он ҳаҷми ҷавобро иваз
// мекунад.
export const WBS_FILTER_DEFAULTS: WbsFilterValues = {
  q: "",
  status: "",
  node_type: "",
  include_archived: false,
  view: "tree",
};

/** Филтрҳои саҳифаи ҷадвал. */
export interface ScheduleFilterValues extends ConstructionFilterValues {
  q: string;
  /** `timeline` ё `table` — §28: ҳар график алтернативаи ҷадвалӣ дорад. */
  view: string;
  /** Танҳо сатрҳои роҳи критикӣ. */
  critical_only: boolean;
  /** Танҳо сатрҳои мӯҳлатгузашта/зери хатар. */
  risk_only: boolean;
  /** `id`-и baseline барои муқоиса; `""` = муқоиса нест. */
  baseline: string;
}

export const SCHEDULE_FILTER_DEFAULTS: ScheduleFilterValues = {
  q: "",
  view: "timeline",
  critical_only: false,
  risk_only: false,
  baseline: "",
};

/** Филтрҳои саҳифаи marra — ҳарду СЕРВЕРӢ (`filterset_fields`-и backend). */
export interface MilestoneFilterValues extends ConstructionFilterValues {
  status: string;
  /** `""` = ҳама, `"true"`/`"false"` — сеҳолата. */
  is_critical: string;
}

export const MILESTONE_FILTER_DEFAULTS: MilestoneFilterValues = {
  status: "",
  is_critical: "",
};

/** Филтрҳои саҳифаи шаблонҳо. */
export interface TemplateFilterValues extends ConstructionFilterValues {
  search: string;
  scope: string;
  is_active: string;
}

export const TEMPLATE_FILTER_DEFAULTS: TemplateFilterValues = {
  search: "",
  scope: "",
  is_active: "",
};

/**
 * Ҳаҷми як дархости дарахт.
 *
 * Дарахт ҲАМЕША пурра бор мешавад: намуди tree бе волидон бемаъно аст ва
 * саҳифабандии серверӣ маҳз волидонро мебурид. 500 ҳадди `max_length`-и
 * `WbsReorderSerializer` аст — яъне қарордоди худи backend барои «як волид чанд
 * фарзанд дошта метавонад».
 */
export const WBS_TREE_PAGE_SIZE = 500;

/** Ҳамон сабаб барои сатрҳои ҷадвал ва вобастагиҳо. */
export const SCHEDULE_PAGE_SIZE = 500;

/**
 * Сегменти динамикии масир ҳамчун ЯК сатр.
 *
 * `useParams()`-и Next барои `[...slug]` массив медиҳад ва барои роҳи набуда
 * `undefined`. Ҳар саҳифа ин санҷишро такрор мекард ва як ҷо фаромӯш мешуд —
 * он гоҳ `projectId` сатри `"undefined"` мешуд ва ба URL-и дархост мерафт.
 */
export function routeParam(value: string | string[] | undefined): string | null {
  if (typeof value === "string") return value === "" ? null : value;
  if (Array.isArray(value)) return value[0] ?? null;
  return null;
}

/**
 * Матни сабаб барои амалҳое, ки backend сабабро ихтиёрӣ мекунад.
 *
 * Сабаб ба таърихи `ConstructionStatusHistory` меравад ва сатри холӣ он ҷо
 * «кӣ ва чаро»-ро бе ҷавоб мемонд.
 */
export const DEFAULT_REASON_MAX_LENGTH = 255;
