// Shared domain types mirroring the backend API (06-api/*).
//
// ҚОИДАИ АСОСӢ: пул ва масоҳат ҳамеша Decimal-и СТРИНГ мебошанд
// (DRF `COERCE_DECIMAL_TO_STRING=true`). Ҳеҷ гоҳ бо `parseFloat` ҳисоб накунед —
// сатрро танҳо барои НАМОИШ формат кунед (ниг. `formatMoney` дар @buildhub/i18n).
//
// Майдонҳое, ки бо `?` нишон дода шудаанд, дар serializer-и РӮЙХАТ намеоянд ва
// танҳо дар ҷавоби detail (retrieve/create/update) мавҷуданд.

/** UUID-и объект (сатр). */
export type UUID = string;
/** Санаи ISO-8601, масалан "2026-07-25". */
export type ISODate = string;
/** Вақти ISO-8601 бо минтақаи вақт, масалан "2026-07-25T09:30:00Z". */
export type ISODateTime = string;
/** Decimal-и сериализатсияшуда — ҳамеша сатр, ҳеҷ гоҳ number. */
export type DecimalString = string;

export interface ApiErrorDetailField {
  field: string;
  code: string;
  message: string;
  params?: Record<string, unknown>;
}

export interface ApiError {
  code: string;
  message: string;
  details: ApiErrorDetailField[] | Record<string, unknown> | null;
  request_id: string;
}

export interface User {
  id: UUID;
  email: string;
  phone: string;
  first_name: string;
  last_name: string;
  full_name: string;
  /** Backend танҳо tg/ru-ро нигоҳ медорад; UI илова бар ин en дорад. */
  preferred_language: "tg" | "ru";
  timezone: string;
  is_active: boolean;
}

export interface CompanySummary {
  id: UUID;
  name: string;
  slug: string;
  membership_id: UUID;
  job_title: string;
}

export interface MeResponse {
  user: User;
  current_company_id: UUID | null;
  permissions: string[];
  companies: CompanySummary[];
}

export interface LoginResponse {
  access: string;
  /**
   * `refresh` дигар дар ин ҷо НЕСТ — он дар cookie-и HttpOnly меравад, то
   * JavaScript (ва бинобар ин XSS) ба он дастрасӣ надошта бошад.
   */
  csrf_token?: string;
  user: User;
  companies: CompanySummary[];
}

export interface Branch {
  id: UUID;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  is_head_office: boolean;
  status: "active" | "inactive";
  created_at: ISODateTime;
}

export interface Membership {
  id: UUID;
  user: { id: UUID; email: string; full_name: string };
  status: string;
  job_title: string;
  roles: string[];
  joined_at: ISODateTime | null;
  created_at: ISODateTime;
}

export interface AuditEvent {
  id: UUID;
  action: string;
  category: string;
  actor: string | null;
  severity: string;
  entity_type: string;
  occurred_at: ISODateTime;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// --- Enum-ҳои домен (Phase 2) ------------------------------------------------
// Ҳар кадом айнан аз `TextChoices`-и backend гирифта шудааст.

export type ProjectStatus =
  | "draft"
  | "planned"
  | "active"
  | "paused"
  | "completed"
  | "archived"
  | "cancelled";

export type ProjectType =
  | "residential"
  | "commercial"
  | "mixed_use"
  | "industrial"
  | "renovation"
  | "other";

export type BuildingStatus =
  | "draft"
  | "planned"
  | "under_construction"
  | "completed"
  | "commissioned"
  | "paused"
  | "archived"
  | "cancelled";

export type ConstructionType = "monolithic" | "brick" | "panel" | "frame" | "mixed" | "other";

export type FloorType =
  | "basement"
  | "parking"
  | "technical"
  | "ground"
  | "residential"
  | "commercial"
  | "penthouse"
  | "roof"
  | "other";

export type UnitTypeCategory =
  | "residential"
  | "commercial"
  | "parking"
  | "storage"
  | "technical"
  | "land"
  | "other";

export type UnitStatus =
  | "draft"
  | "available"
  | "reserved"
  | "booked"
  | "sold"
  | "blocked"
  | "not_for_sale"
  | "cancelled"
  | "archived";

export type FinishingType = "none" | "rough" | "pre_finished" | "finished" | "turnkey" | "designer";

export type UnitCondition = "under_construction" | "new" | "good" | "needs_repair";

export type ViewType = "street" | "courtyard" | "park" | "mountain" | "river" | "city" | "mixed";

export type DiscountType = "none" | "percent" | "fixed";

export type PricingAreaType = "total" | "living" | "weighted";

export type HistorySource =
  | "manual"
  | "bulk_update"
  | "import"
  | "campaign"
  | "market_adjustment"
  | "correction"
  | "system"
  | "reverse_sale";

export type ImportJobStatus =
  | "pending"
  | "validated"
  | "importing"
  | "completed"
  | "failed"
  | "cancelled";

export type ImportJobKind = "units";

export type UnitMediaKind = "photo" | "render" | "floorplan" | "panorama" | "video" | "other";

export type UnitDocumentType =
  | "contract"
  | "plan"
  | "passport"
  | "certificate"
  | "legal"
  | "other";

/** Навъи медиа барои Лоиҳа/Бино (аз `AttachmentMediaKind`). */
export type AttachmentMediaKind =
  | "cover"
  | "gallery"
  | "rendering"
  | "floor_plan"
  | "master_plan"
  | "construction_photo"
  | "video"
  | "panorama"
  | "other";

/** Навъи ҳуҷҷат барои Лоиҳа/Бино (аз `AttachmentDocType`). */
export type AttachmentDocumentType =
  | "project_plan"
  | "building_permit"
  | "cadastral"
  | "technical_passport"
  | "floor_plan"
  | "contract_template"
  | "sales_brochure"
  | "certificate"
  | "legal"
  | "other";

export type FeatureValueType = "boolean" | "text" | "integer" | "decimal" | "choice";

// Рӯйхатҳои омода барои филтрҳо ва луғатҳо.
// ДИҚҚАТ: инҳо барои ГУЗАРИШИ ҳолат истифода намешаванд — гузаришҳои иҷозатдода
// танҳо аз `GET /units/{id}/allowed-actions/` гирифта мешаванд.
export const UNIT_STATUSES: readonly UnitStatus[] = [
  "draft",
  "available",
  "reserved",
  "booked",
  "sold",
  "blocked",
  "not_for_sale",
  "cancelled",
  "archived",
];

export const PROJECT_STATUSES: readonly ProjectStatus[] = [
  "draft",
  "planned",
  "active",
  "paused",
  "completed",
  "archived",
  "cancelled",
];

export const BUILDING_STATUSES: readonly BuildingStatus[] = [
  "draft",
  "planned",
  "under_construction",
  "completed",
  "commissioned",
  "paused",
  "archived",
  "cancelled",
];

export const FINISHING_TYPES: readonly FinishingType[] = [
  "none",
  "rough",
  "pre_finished",
  "finished",
  "turnkey",
  "designer",
];

export const UNIT_CONDITIONS: readonly UnitCondition[] = [
  "under_construction",
  "new",
  "good",
  "needs_repair",
];

export const VIEW_TYPES: readonly ViewType[] = [
  "street",
  "courtyard",
  "park",
  "mountain",
  "river",
  "city",
  "mixed",
];

export const DISCOUNT_TYPES: readonly DiscountType[] = ["none", "percent", "fixed"];

export const PRICING_AREA_TYPES: readonly PricingAreaType[] = ["total", "living", "weighted"];

// --- Project -----------------------------------------------------------------
export interface Project {
  id: UUID;
  name: string;
  code: string;
  status: ProjectStatus;
  project_type: ProjectType;
  city: string;
  currency: string;
  is_active: boolean;
  archived_at: ISODateTime | null;
  buildings_count: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
  // --- танҳо дар detail ---
  slug?: string;
  description?: string;
  country?: string;
  region?: string;
  district?: string;
  address?: string;
  latitude?: DecimalString | null;
  longitude?: DecimalString | null;
  planned_start_date?: ISODate | null;
  actual_start_date?: ISODate | null;
  planned_completion_date?: ISODate | null;
  actual_completion_date?: ISODate | null;
  total_land_area?: DecimalString | null;
  total_building_area?: DecimalString | null;
  default_price_per_m2?: DecimalString | null;
  cover_image?: UUID | null;
  created_by?: UUID | null;
  updated_by?: UUID | null;
}

/** Ҷавоби `GET /projects/{id}/summary/`. */
export interface ProjectSummary {
  project_id: UUID;
  name: string;
  status: ProjectStatus;
  currency: string;
  buildings: number;
}

export interface ProjectWriteBody {
  name?: string;
  code?: string;
  slug?: string;
  description?: string;
  project_type?: string;
  country?: string;
  region?: string;
  city?: string;
  district?: string;
  address?: string;
  latitude?: DecimalString | null;
  longitude?: DecimalString | null;
  planned_start_date?: ISODate | null;
  actual_start_date?: ISODate | null;
  planned_completion_date?: ISODate | null;
  actual_completion_date?: ISODate | null;
  total_land_area?: DecimalString | null;
  total_building_area?: DecimalString | null;
  currency?: string;
  default_price_per_m2?: DecimalString | null;
  is_active?: boolean;
}

// --- Building ----------------------------------------------------------------
export interface Building {
  id: UUID;
  project: UUID;
  name: string;
  code: string;
  building_number: string;
  status: BuildingStatus;
  construction_type: ConstructionType | "";
  floors_above_ground: number;
  is_active: boolean;
  archived_at: ISODateTime | null;
  sort_order: number;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
  // --- танҳо дар detail ---
  description?: string;
  floors_below_ground?: number;
  planned_completion_date?: ISODate | null;
  actual_completion_date?: ISODate | null;
  total_area?: DecimalString | null;
  saleable_area?: DecimalString | null;
  address?: string;
  latitude?: DecimalString | null;
  longitude?: DecimalString | null;
  cover_image?: UUID | null;
  created_by?: UUID | null;
  updated_by?: UUID | null;
}

export interface BuildingWriteBody {
  project?: UUID;
  name?: string;
  code?: string;
  building_number?: string;
  description?: string;
  construction_type?: string;
  floors_above_ground?: number;
  floors_below_ground?: number;
  planned_completion_date?: ISODate | null;
  actual_completion_date?: ISODate | null;
  total_area?: DecimalString | null;
  saleable_area?: DecimalString | null;
  address?: string;
  latitude?: DecimalString | null;
  longitude?: DecimalString | null;
  sort_order?: number;
  is_active?: boolean;
}

// --- Block / Entrance / Floor ------------------------------------------------
export interface Block {
  id: UUID;
  building: UUID;
  name: string;
  code: string;
  description: string;
  sort_order: number;
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

export interface BlockWriteBody {
  building?: UUID;
  name?: string;
  code?: string;
  description?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface Entrance {
  id: UUID;
  building: UUID;
  block: UUID | null;
  name: string;
  code: string;
  description: string;
  min_floor: number | null;
  max_floor: number | null;
  sort_order: number;
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

export interface EntranceWriteBody {
  building?: UUID;
  block?: UUID | null;
  name?: string;
  code?: string;
  description?: string;
  min_floor?: number | null;
  max_floor?: number | null;
  sort_order?: number;
  is_active?: boolean;
}

export interface Floor {
  id: UUID;
  building: UUID;
  block: UUID | null;
  entrance: UUID | null;
  /** Манфӣ = таҳхона, 0 = ошёнаи замин, мусбат = боло. */
  number: number;
  label: string;
  floor_type: FloorType;
  sort_order: number;
  is_active: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

export interface FloorWriteBody {
  building?: UUID;
  block?: UUID | null;
  entrance?: UUID | null;
  number?: number;
  label?: string;
  floor_type?: string;
  sort_order?: number;
  is_active?: boolean;
}

// --- UnitType ----------------------------------------------------------------
export interface UnitType {
  id: UUID;
  /** `null` = навъи глобалӣ (танҳо барои хондан). */
  company: UUID | null;
  code: string;
  name: string;
  category: UnitTypeCategory;
  description: string;
  icon: string;
  is_active: boolean;
  sort_order: number;
  created_at: ISODateTime;
}

export interface UnitTypeWriteBody {
  code?: string;
  name?: string;
  category?: string;
  description?: string;
  icon?: string;
  is_active?: boolean;
  sort_order?: number;
}

// --- Unit --------------------------------------------------------------------
/**
 * Объекти фурӯшшаванда.
 *
 * Майдонҳои ҳатмӣ = майдонҳои `UnitListSerializer`; боқимонда танҳо дар
 * ҷавоби detail меоянд, бинобар ин ихтиёрӣ (`?`) мебошанд.
 * `status` ва нархҳо тавассути `update` тағйир намеёбанд — барои онҳо
 * `change-status` / `change-price` истифода мешаванд.
 */
export interface Unit {
  id: UUID;
  project: UUID;
  building: UUID;
  block: UUID | null;
  entrance: UUID | null;
  floor: UUID | null;
  unit_type: UUID | null;
  number: string;
  label: string;
  status: UnitStatus;
  rooms: number;
  floor_number: number | null;
  total_area: DecimalString | null;
  currency: string;
  base_price: DecimalString | null;
  current_price: DecimalString | null;
  is_active: boolean;
  archived_at: ISODateTime | null;
  position: number;
  sort_order: number;
  row_version: number;

  // --- шиносоӣ (detail) ---
  code?: string;
  internal_code?: string;
  cadastral_number?: string;
  external_reference?: string;

  // --- геометрия (detail) ---
  bedrooms?: number;
  bathrooms?: number;
  balconies_count?: number;
  living_area?: DecimalString | null;
  kitchen_area?: DecimalString | null;
  balcony_area?: DecimalString | null;
  terrace_area?: DecimalString | null;
  commercial_area?: DecimalString | null;
  /** Масоҳати вазндор (балкон бо коэффитсиент) — барои нархгузорӣ. */
  weighted_area?: DecimalString | null;
  land_area?: DecimalString | null;
  ceiling_height?: DecimalString | null;
  orientation?: string;
  view?: string;

  // --- хусусиятҳо (detail) ---
  finishing_type?: FinishingType | "";
  condition?: UnitCondition | "";
  view_type?: ViewType | "";
  is_furnished?: boolean;
  is_corner?: boolean;
  is_duplex?: boolean;
  is_accessible?: boolean;
  is_featured?: boolean;
  /** Дар каталоги оммавӣ нишон дода шавад? */
  is_public?: boolean;

  // --- фурӯш (detail) ---
  availability_date?: ISODate | null;
  reservation_expires_at?: ISODateTime | null;
  sales_note?: string;
  blocked_reason?: string;
  /** То ин сана нархро тағйир додан мумкин нест. */
  price_locked_until?: ISODateTime | null;
  price_note?: string;

  // --- нархгузорӣ (detail) ---
  price_per_m2?: DecimalString | null;
  discount_type?: DiscountType;
  discount_value?: DecimalString;
  discount_amount?: DecimalString | null;
  /** Майдони таърихӣ — баробари `discount_value` вақте discount_type=percent. */
  discount_percent?: DecimalString;
  /** Нархи ниҳоӣ баъди тахфиф (манбаи ҳақиқат барои фурӯш). */
  final_price?: DecimalString | null;
  pricing_area_type?: PricingAreaType;

  // --- дигар (detail) ---
  cover_image?: UUID | null;
  created_by?: UUID | null;
  updated_by?: UUID | null;
  created_at?: ISODateTime;
  updated_at?: ISODateTime;
}

/** Маҷмӯи майдонҳое, ки `GET /units/` бармегардонад. */
export type UnitListItem = Pick<
  Unit,
  | "id"
  | "project"
  | "building"
  | "block"
  | "entrance"
  | "floor"
  | "unit_type"
  | "number"
  | "label"
  | "status"
  | "rooms"
  | "floor_number"
  | "total_area"
  | "currency"
  | "base_price"
  | "current_price"
  | "is_active"
  | "archived_at"
  | "position"
  | "sort_order"
  | "row_version"
>;

export interface UnitWriteBody {
  project?: UUID;
  building?: UUID;
  block?: UUID | null;
  entrance?: UUID | null;
  floor?: UUID | null;
  unit_type?: UUID | null;
  number?: string;
  code?: string;
  label?: string;
  rooms?: number;
  bathrooms?: number;
  floor_number?: number | null;
  total_area?: DecimalString | null;
  living_area?: DecimalString | null;
  kitchen_area?: DecimalString | null;
  balcony_area?: DecimalString | null;
  ceiling_height?: DecimalString | null;
  orientation?: string;
  view?: string;
  /** Танҳо ҳангоми СОХТАН — баъдан `change-price` лозим аст. */
  currency?: string;
  price_per_m2?: DecimalString | null;
  base_price?: DecimalString | null;
  discount_percent?: DecimalString | null;
  position?: number;
  sort_order?: number;
  is_active?: boolean;
}

export interface UnitChangePriceBody {
  base_price?: DecimalString | null;
  price_per_m2?: DecimalString | null;
  discount_type?: DiscountType | null;
  discount_value?: DecimalString | null;
  /** Майдони таърихӣ — баробари `discount_type="percent"`. */
  discount_percent?: DecimalString | null;
  reason?: string;
}

export interface UnitReverseSaleBody {
  /** Сабаб ҳатмист. */
  reason: string;
  contract_id?: string;
  cancellation_reference?: string;
  approved_by?: string;
}

// --- Amalҳои иҷозатдодашуда (манбаи ҳақиқат барои UI) -----------------------
export interface AllowedStatusTransition {
  to_status: UnitStatus;
  requires_reason: boolean;
  /** Иҷозати иловагӣ ғайр аз `unit.change_status` (ё `null`). */
  required_permission: string | null;
}

/**
 * Ҷавоби `GET /units/{id}/allowed-actions/`.
 *
 * UI бояд ТАНҲО ҳаминро истифода барад — рӯйхати ҳолатҳо ҳеҷ гоҳ дар frontend
 * hardcode намешавад.
 */
export interface AllowedActions {
  unit_id: UUID;
  status: UnitStatus;
  row_version: number;
  price_locked: boolean;
  actions: string[];
  allowed_status_transitions: AllowedStatusTransition[];
}

// --- Таърихи ҳолат ва нарх ---------------------------------------------------
export interface UnitStatusHistory {
  id: UUID;
  unit: UUID;
  from_status: UnitStatus | "";
  to_status: UnitStatus;
  reason: string;
  source: HistorySource;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

export interface UnitPriceHistory {
  id: UUID;
  unit: UUID;
  currency: string;
  old_price_per_m2: DecimalString | null;
  new_price_per_m2: DecimalString | null;
  old_base_price: DecimalString | null;
  new_base_price: DecimalString | null;
  old_discount_type: DiscountType | "";
  new_discount_type: DiscountType | "";
  old_discount_value: DecimalString | null;
  new_discount_value: DecimalString | null;
  old_discount_amount: DecimalString | null;
  new_discount_amount: DecimalString | null;
  old_final_price: DecimalString | null;
  new_final_price: DecimalString | null;
  /** Майдонҳои таърихӣ (мутобиқати рӯйхати кӯҳна). */
  old_current_price: DecimalString | null;
  new_current_price: DecimalString | null;
  price_per_m2: DecimalString | null;
  discount_percent: DecimalString;
  reason: string;
  source: HistorySource;
  metadata: Record<string, unknown>;
  actor_role: string;
  version_before: number | null;
  version_after: number | null;
  changed_by: UUID | null;
  created_at: ISODateTime;
}

// --- Хусусиятҳои объект ------------------------------------------------------
export interface UnitFeatureDefinition {
  id: UUID;
  /** `null` = таърифи глобалӣ. */
  company: UUID | null;
  code: string;
  name: string;
  description: string;
  value_type: FeatureValueType;
  /** Барои кадом категорияи объект (холӣ = ҳама). */
  applies_to_category: UnitTypeCategory | "";
  /** Барои `value_type="choice"`. */
  choices: string[];
  is_filterable: boolean;
  is_active: boolean;
  sort_order: number;
  is_global: boolean;
  is_editable: boolean;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface UnitFeatureDefinitionWriteBody {
  code?: string;
  name?: string;
  description?: string;
  value_type?: string;
  applies_to_category?: string;
  choices?: string[];
  is_filterable?: boolean;
  is_active?: boolean;
  sort_order?: number;
}

/** Қимати хом; `decimal` ҳамчун сатр меояд, то дақиқӣ гум нашавад. */
export type FeatureValue = boolean | string | number | null;

export interface UnitFeatureValue {
  id: UUID;
  unit: UUID;
  feature: UUID;
  feature_code: string;
  feature_name: string;
  value_type: FeatureValueType;
  value: FeatureValue;
  value_boolean: boolean | null;
  value_text: string;
  value_integer: number | null;
  value_decimal: DecimalString | null;
  value_choice: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
}

export interface UnitFeatureValueWriteBody {
  unit: UUID;
  feature: UUID;
  value: FeatureValue;
}

// --- Медиа ва ҳуҷҷатҳо -------------------------------------------------------
interface AttachmentBase {
  id: UUID;
  file: UUID;
  title: string;
  original_filename: string;
  content_type: string;
  size: number;
  uploaded_by: UUID | null;
  created_at: ISODateTime;
}

interface MediaBase extends AttachmentBase {
  caption: string;
  is_cover: boolean;
  sort_order: number;
  /** URL-и имзошуда (presigned); `null` агар файл ҳанӯз омода набошад. */
  url: string | null;
}

export interface ProjectMedia extends MediaBase {
  project: UUID;
  kind: AttachmentMediaKind;
}

export interface BuildingMedia extends MediaBase {
  building: UUID;
  kind: AttachmentMediaKind;
}

export interface UnitMedia extends AttachmentBase {
  unit: UUID;
  kind: UnitMediaKind;
  caption: string;
  is_cover: boolean;
  sort_order: number;
  url: string | null;
}

export interface ProjectDocument extends AttachmentBase {
  project: UUID;
  doc_type: AttachmentDocumentType;
  is_confidential: boolean;
  url: string | null;
}

export interface BuildingDocument extends AttachmentBase {
  building: UUID;
  doc_type: AttachmentDocumentType;
  is_confidential: boolean;
  url: string | null;
}

/** ЭЗОҲ: serializer-и ҳуҷҷати объект `url` намедиҳад — `download` истифода шавад. */
export interface UnitDocument extends AttachmentBase {
  unit: UUID;
  doc_type: UnitDocumentType;
  is_confidential: boolean;
}

export interface MediaWriteBody {
  file: UUID;
  kind?: string;
  title?: string;
  caption?: string;
  is_cover?: boolean;
  sort_order?: number;
}

export interface DocumentWriteBody {
  file: UUID;
  doc_type?: string;
  title?: string;
  is_confidential?: boolean;
}

/** Ҷавоби `.../download/` — URL-и имзошуда бо мӯҳлат (сония). */
export interface DownloadUrl {
  url: string;
  expires_in: number;
}

// --- Воридот (import) --------------------------------------------------------
export interface ImportRowResult {
  row: number;
  valid: boolean;
  errors: Record<string, unknown> | null;
  number: string | null;
}

export interface ImportJob {
  id: UUID;
  kind: ImportJobKind;
  project: UUID | null;
  building: UUID | null;
  original_filename: string;
  status: ImportJobStatus;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  created_rows: number;
  created_by: UUID | null;
  created_at: ISODateTime;
  started_at: ISODateTime | null;
  finished_at: ISODateTime | null;
  // --- танҳо дар detail ---
  content_type?: string;
  header_errors?: Array<Record<string, unknown>>;
  row_results?: ImportRowResult[];
}

// --- Amalиёти оммавӣ (bulk) --------------------------------------------------
export interface BulkCreateBody {
  mode?: "preview" | "commit";
  building?: UUID | null;
  defaults?: Record<string, unknown>;
  items: Array<Record<string, unknown>>;
}

export interface BulkCreateItemResult {
  index: number;
  number: string | null;
  valid: boolean;
  errors: Record<string, unknown> | null;
}

export interface BulkCreateResult {
  mode: "preview" | "commit";
  count: number;
  valid: boolean;
  created: UUID[];
  created_count: number;
  items: BulkCreateItemResult[];
}

export interface BulkUpdateBody {
  mode?: "preview" | "commit";
  unit_ids?: UUID[];
  filters?: Record<string, string | number | boolean>;
  changes: Record<string, unknown>;
}

export interface BulkUpdateError {
  id: UUID;
  error: string;
  from: UnitStatus;
  to: UnitStatus;
}

export interface BulkUpdateResult {
  mode: "preview" | "commit";
  matched: number;
  valid: boolean;
  errors: BulkUpdateError[];
  changes: Record<string, unknown>;
  updated: number;
}

// --- Шаҳматӣ (chessboard) ва омор ---------------------------------------------
export interface ChessboardCell {
  id: UUID;
  number: string;
  label: string;
  status: UnitStatus;
  rooms: number;
  total_area: DecimalString | null;
  base_price: DecimalString | null;
  current_price: DecimalString | null;
  currency: string;
  position: number;
  unit_type: UUID | null;
}

export interface ChessboardFloor {
  floor_number: number | null;
  units: ChessboardCell[];
}

export interface Chessboard {
  building: { id: UUID; name: string; code: string; status: BuildingStatus };
  floors: ChessboardFloor[];
  unit_count: number;
  status_counts: Record<string, number>;
}

export interface InventoryStats {
  unit_count: number;
  by_status: Record<string, number>;
  area: { total: DecimalString; available: DecimalString; sold: DecimalString };
  value: { total: DecimalString; available: DecimalString; sold: DecimalString };
  available_count: number;
  reserved_count: number;
  sold_count: number;
  avg_price_per_m2: DecimalString | null;
  sell_through_rate: DecimalString;
}
