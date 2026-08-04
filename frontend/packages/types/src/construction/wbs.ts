// Типҳои WBS, ҷойгиршавӣ ва шаблон (Phase 5.1).
//
// САРЧАШМА: `backend/apps/construction/serializers_wbs.py` ва
// `backend/apps/construction/models.py` / `models_template.py`.
// Ҳар майдон аз рӯйхати `Meta.fields`-и serializer гирифта шудааст, ҳар
// `null` аз `null=True`-и модел. Тағйири backend тести қарордодро СУРХ мекунад.

import type {
  ConstructionListParams,
  ConstructionVersionBody,
  DecimalString,
  ISODateTime,
  UUID,
} from "./common";

// --- Enum-ҳо (аз `models.py`) ------------------------------------------------
//
// *** ЧАРО РӮЙХАТИ `const` ВА НА ТАНҲО `type` ***
// Модули сохтмон endpoint-и `meta/enums/` НАДОРАД (бар хилофи CRM), бинобар ин
// рӯйхат бояд дар frontend бошад. Массиви `as const` ба тест имкон медиҳад
// онро бо `TextChoices`-и Python муқоиса кунад — бе он drift ноаён мемонд.

/** `WorkBreakdownNode.NodeType`. */
export const WBS_NODE_TYPES = ["phase", "category", "work_package", "milestone_group"] as const;
export type WbsNodeType = (typeof WBS_NODE_TYPES)[number];

/** `WorkBreakdownNode.Status`. */
export const WBS_NODE_STATUSES = ["draft", "active", "completed", "archived"] as const;
export type WbsNodeStatus = (typeof WBS_NODE_STATUSES)[number];

/** `ConstructionLocation.Kind`. */
export const CONSTRUCTION_LOCATION_KINDS = [
  "project",
  "building",
  "block",
  "entrance",
  "floor",
  "unit",
  "zone",
] as const;
export type ConstructionLocationKind = (typeof CONSTRUCTION_LOCATION_KINDS)[number];

/** `ConstructionLocation.Zone` — холӣ мешавад, агар `kind !== "zone"`. */
export const CONSTRUCTION_LOCATION_ZONES = [
  "site",
  "foundation",
  "roof",
  "facade",
  "yard",
  "parking",
  "technical_room",
  "other",
] as const;
export type ConstructionLocationZone = (typeof CONSTRUCTION_LOCATION_ZONES)[number];

/** `WbsTemplate.Scope`. */
export const WBS_TEMPLATE_SCOPES = [
  "residential",
  "commercial",
  "mixed",
  "infrastructure",
  "generic",
] as const;
export type WbsTemplateScope = (typeof WBS_TEMPLATE_SCOPES)[number];

// --- Гиреҳи WBS --------------------------------------------------------------
/**
 * Гиреҳи дарахти корҳо — `serializers_wbs.WbsNodeSerializer`.
 *
 * `ancestor_ids` `SerializerMethodField` аст ва дарахтро дар UI бе дархости
 * иловагӣ месозад; `path` намояндагии матнии ҳамон занҷир аст.
 */
export interface WbsNode {
  id: UUID;
  project: UUID;
  stage: UUID | null;
  parent: UUID | null;
  path: string;
  depth: number;
  ancestor_ids: UUID[];
  node_type: WbsNodeType;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  status: WbsNodeStatus;
  /** `DecimalField(max_digits=10, decimal_places=4)` — вазни гиреҳ дар ҳисоби пешрафт. */
  weight: DecimalString;
  responsible_user: UUID | null;
  /** `UserNameField` — ҳамеша сатр; барои FK-и `NULL` сатри холӣ. */
  responsible_user_name: string;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_wbs.WbsNodeCreateSerializer` — `project` аз URL меояд, на аз бадан. */
export interface WbsNodeCreateBody {
  parent?: UUID | null;
  stage?: UUID | null;
  node_type?: WbsNodeType;
  code: string;
  name: string;
  description?: string;
  sort_order?: number | null;
  weight?: DecimalString | null;
  responsible_user?: UUID | null;
}

/**
 * `serializers_wbs.WbsNodeUpdateSerializer`.
 *
 * `parent` ва `status` ин ҷо НЕСТанд — кӯчонидан (`move/`) ва ивази ҳолат
 * (`status/`) амалҳои алоҳидаанд, зеро ҳар кадоми онҳо қоидаи худро дорад.
 * Backend ҳадди ақал ЯК майдонро ғайр аз `expected_version` талаб мекунад.
 */
export interface WbsNodeUpdateBody extends ConstructionVersionBody {
  stage?: UUID | null;
  node_type?: WbsNodeType;
  code?: string;
  name?: string;
  description?: string;
  sort_order?: number;
  weight?: DecimalString;
  responsible_user?: UUID | null;
}

/** `serializers_wbs.WbsMoveSerializer` — `new_parent=null` = решаи лоиҳа. */
export interface WbsMoveBody extends ConstructionVersionBody {
  new_parent?: UUID | null;
  reason?: string;
}

/** `serializers_wbs.WbsStatusSerializer`. */
export interface WbsStatusChangeBody extends ConstructionVersionBody {
  to_status: WbsNodeStatus;
  reason?: string;
}

/** `serializers_wbs.WbsArchiveSerializer`. */
export interface WbsArchiveBody extends ConstructionVersionBody {
  reason?: string;
}

/**
 * `serializers_wbs.WbsReorderSerializer`.
 *
 * `ordered_ids` бояд МАҲЗ ҳамаи фарзандони ҷории ҳамон волид бошад — рӯйхати
 * нопурра дар service рад мешавад.
 */
export interface WbsReorderBody {
  parent?: UUID | null;
  ordered_ids: UUID[];
}

/** Филтрҳои `GET /construction/wbs/` — `filterset_fields`-и `WbsNodeViewSet`. */
export type WbsNodeFilters = ConstructionListParams & {
  project?: UUID;
  parent?: UUID;
  status?: WbsNodeStatus;
  node_type?: WbsNodeType;
  stage?: UUID;
  /** Гиреҳҳои бойгонишударо низ нишон медиҳад (`_wants_archived`). */
  include_archived?: boolean;
};

/**
 * Филтрҳои `GET /construction/projects/{id}/wbs/`.
 *
 * `parent="null"` — САТРи «null», на қимати `null`: view маҳз ҳамин сатрро
 * месанҷад, то «танҳо решаҳо»-ро аз «филтр гузошта нашуд» ҷудо кунад.
 */
export type ProjectWbsFilters = ConstructionListParams & {
  parent?: UUID | "null";
  include_archived?: boolean;
};

// --- Ҷойгиршавӣ --------------------------------------------------------------
/** `serializers_wbs.ConstructionLocationSerializer`. */
export interface ConstructionLocation {
  id: UUID;
  project: UUID;
  kind: ConstructionLocationKind;
  building: UUID | null;
  block: UUID | null;
  entrance: UUID | null;
  floor: UUID | null;
  unit: UUID | null;
  zone: ConstructionLocationZone | "";
  label: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * `serializers_wbs.ConstructionLocationWriteSerializer`.
 *
 * Истинодҳо UUID-и хом мебошанд — қасдан: тамоми санҷиш (ширкат, лоиҳа,
 * занҷири бино→блок→ошёна) дар `services_location` аст ва ЯК коди хато
 * медиҳад — `construction_location_invalid`.
 */
export interface ConstructionLocationCreateBody {
  project: UUID;
  kind: ConstructionLocationKind;
  building?: UUID | null;
  block?: UUID | null;
  entrance?: UUID | null;
  floor?: UUID | null;
  unit?: UUID | null;
  zone?: ConstructionLocationZone | "";
}

/** Филтрҳои `GET /construction/locations/`. */
export type ConstructionLocationFilters = ConstructionListParams & {
  project?: UUID;
  kind?: ConstructionLocationKind;
  building?: UUID;
  floor?: UUID;
  unit?: UUID;
};

// --- Шаблонҳо ----------------------------------------------------------------
/** `serializers_wbs.WbsTemplateNodeSerializer`. */
export interface WbsTemplateNode {
  id: UUID;
  template: UUID;
  parent: UUID | null;
  path: string;
  depth: number;
  node_type: WbsNodeType;
  code: string;
  name: string;
  description: string;
  sort_order: number;
  weight: DecimalString;
  default_duration_days: number | null;
}

/** `serializers_wbs.WbsTemplateSerializer` — сатри рӯйхат. */
export interface WbsTemplate {
  id: UUID;
  code: string;
  name: string;
  description: string;
  scope: WbsTemplateScope;
  /** Шаблони системавӣ таҳрир намешавад. */
  is_system: boolean;
  is_active: boolean;
  version: number;
  node_count: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** `serializers_wbs.WbsTemplateDetailSerializer` — ҳамон + гиреҳҳо. */
export interface WbsTemplateDetail extends WbsTemplate {
  nodes: WbsTemplateNode[];
}

/**
 * `serializers_wbs.WbsTemplateApplySerializer`.
 *
 * `dry_run` дар backend ПЕШФАРЗ `true` аст — татбиқ амали бебозгашт мебошад.
 * Барои ҳамин ин ҷо низ он ихтиёрист ва набудани он «пешнамоиш» маъно дорад.
 */
export interface WbsTemplateApplyBody {
  project: UUID;
  parent?: UUID | null;
  stage?: UUID | null;
  dry_run?: boolean;
  idempotency_key?: string;
}

/** Як сатри натиҷаи татбиқ — `serializers_wbs.WbsTemplateApplyItemSerializer`. */
export interface WbsTemplateApplyItem {
  template_node_id: UUID;
  /** Дар `dry_run` ҳамеша `null` — гиреҳ ҳанӯз сохта нашудааст. */
  node_id: UUID | null;
  source_code: string;
  code: string;
  /** `true`, агар код бо коди мавҷуда бархӯрд мекард ва иваз шуд. */
  renamed: boolean;
  name: string;
  node_type: string;
  depth: number;
  sort_order: number;
  weight: DecimalString;
}

/** `serializers_wbs.WbsTemplateApplyResultSerializer`. */
export interface WbsTemplateApplyResult {
  dry_run: boolean;
  /** `true`, агар ҳамон `idempotency_key` аллакай татбиқ шуда бошад. */
  already_applied: boolean;
  template_id: UUID;
  template_version: number;
  project_id: UUID;
  parent_id: UUID | null;
  idempotency_key: string;
  created_count: number;
  /** `коди аслӣ -> коди нав` барои ҳар гиреҳи номиваз. */
  renamed_codes: Record<string, string>;
  items: WbsTemplateApplyItem[];
}

/** Филтрҳои `GET /construction/templates/`. */
export type WbsTemplateFilters = ConstructionListParams & {
  scope?: WbsTemplateScope;
  is_active?: boolean;
  is_system?: boolean;
};
