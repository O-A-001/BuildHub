// Shared domain types mirroring the backend API (06-api/*).
//
// ҚОИДАИ АСОСӢ: пул ва масоҳат ҳамеша Decimal-и СТРИНГ мебошанд
// (DRF `COERCE_DECIMAL_TO_STRING=true`). Ҳеҷ гоҳ бо `parseFloat` ҳисоб накунед —
// сатрро танҳо барои НАМОИШ формат кунед (ниг. `formatMoney` дар @buildhub/i18n).
//
// Майдонҳое, ки бо `?` нишон дода шудаанд, дар serializer-и РӮЙХАТ намеоянд ва
// танҳо дар ҷавоби detail (retrieve/create/update) мавҷуданд.
//
// ИСТИСНО: типҳои `Unit*` (ниг. поён) ба ҳар serializer алоҳида мувофиқанд —
// он ҷо `?` танҳо дар баданҳои НАВИШТАН вомехӯрад, зеро ҳар ду ҷавоб
// (`UnitListItem`, `UnitDetail`) ҳамаи майдонҳои худро ҳамеша бармегардонанд.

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
  /**
   * Забони афзалиятноки корбар.
   *
   * ``en`` ин ҷо ИЛОВА шуд, зеро эзоҳи пешин («backend танҳо tg/ru-ро нигоҳ
   * медорад») дигар ДУРУСТ НЕСТ: ``accounts.User.Language`` ҳар се забонро
   * дорад ва ``PATCH /auth/me/preferences/`` онҳоро менависад. Бо навъи кӯҳна
   * ҳар кӯшиши гузоштани ``"en"`` дар TypeScript хато медод — яъне интихоби
   * забони англисӣ аз dashboard умуман compile намешуд.
   */
  preferred_language: "tg" | "ru" | "en";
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

/**
 * `POST /api/v1/auth/2fa/setup/` — `TOTPSetupSerializer` (Phase 19).
 *
 * *** ЧАРО `password` ИХТИЁРИСТ, ВАЛЕ ГОҲО ҲАТМӢ ***
 * `services.setup_totp` паролро ТАНҲО он вақт талаб мекунад, ки корбар
 * аллакай дастгоҳи ТАСДИҚШУДА дорад: иваз кардани он ҳамон эътимодномаро
 * мехоҳад, ки хомӯш кардан мехоҳад (ҳарду натиҷаи амниятии якхела доранд —
 * дастгоҳи кӯҳна дигар кор намекунад). Барои насби АВВАЛИН майдон холӣ
 * мемонад. Паролро нодуруст додан `invalid_credentials` (401) медиҳад.
 */
export interface TotpSetupBody {
  password?: string;
}

/**
 * Ҷавоби оғози танзим — `TOTPSetupResponseSerializer`.
 *
 * `secret` ба `pending_secret_encrypted` навишта мешавад ва дастгоҳи ФАЪОЛ то
 * `confirm`-и муваффақ даст нарасида мемонад. Яъне setup-и нимкора (саҳифа
 * баста шуд, телефон гум шуд) 2FA-и кориро НАМЕКУШАД.
 */
export interface TotpSetupResponse {
  /** Калиди base32 — барои дастӣ ворид кардан, вақте камера нест. */
  secret: string;
  /** `otpauth://` URI — маҳз ҳамин сатр ба QR табдил мешавад. */
  provisioning_uri: string;
}

/** `POST /api/v1/auth/2fa/confirm/` — `TOTPConfirmSerializer`. */
export interface TotpConfirmBody {
  code: string;
}

/**
 * Ҷавоби тасдиқ — `TOTPConfirmResponseSerializer`.
 *
 * Ҳашт рамз ЯК МАРОТИБА нишон дода мешаванд ва дар база танҳо hash-и онҳо
 * мемонад (`recovery_code_hashes`). Саҳифа бояд инро ошкоро гӯяд: дуюмбора
 * онҳоро гирифтан ғайриимкон аст.
 */
export interface TotpConfirmResponse {
  recovery_codes: string[];
}

/** `POST /api/v1/auth/2fa/disable/` — `TOTPDisableSerializer`; парол ҲАТМӢ. */
export interface TotpDisableBody {
  password: string;
}

/**
 * `POST /api/v1/auth/password/change/` — `ChangePasswordSerializer`.
 *
 * Ҳарду майдон `trim_whitespace=False` доранд: фосилаи оғоз/анҷом ҷузъи
 * ҳақиқии пароланд ва буридани онҳо паролро хомӯшона иваз мекард.
 *
 * Пас аз муваффақият сервер ҲАМАИ сессияҳоро мебандад (`change_password`),
 * яъне худи корбар низ аз нав ворид мешавад — UI бояд инро пешакӣ гӯяд.
 */
export interface ChangePasswordBody {
  old_password: string;
  new_password: string;
}

/** Ҷавоби `POST /api/v1/auth/logout-all/` — `LogoutAllResponseSerializer`. */
export interface LogoutAllResponse {
  /** Шумораи сессияҳои бекоршуда. */
  revoked: number;
}

/** Ҷавоби матнии сарҳадҳои auth (`DetailResponseSerializer`). */
export interface AuthDetailResponse {
  detail: string;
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
  /**
   * Филиали узвият; `null` = сатҳи тамоми ширкат.
   *
   * Ин майдон ва `suspended_at` дар `MembershipSerializer.Meta.fields`-и
   * backend ҲАМЕША буданд, вале дар ин тип НЕСТ буданд — саҳифаи аъзоён
   * «санаи боздошт»-ро нишон дода наметавонист, зеро TypeScript майдонро
   * умуман намедид. Тести қарордоди `api-client/src/saas` акнун ҳар ду
   * рӯйхатро муқоиса мекунад.
   */
  branch: UUID | null;
  status: string;
  job_title: string;
  roles: string[];
  joined_at: ISODateTime | null;
  suspended_at: ISODateTime | null;
  created_at: ISODateTime;
}

export interface AuditEvent {
  id: UUID;
  action: string;
  category: string;
  actor: string | null;
  /**
   * Номи хондашавандаи иҷрокунанда, аз `UserNameField`.
   *
   * ЧАРО ҷудо аз `actor`: `actor` UUID аст ва ба саволи «КӢ ин корро кард?»
   * ҷавоб намедиҳад. Журнали аудит бе ин майдон вазифаи асосии худро иҷро
   * карда наметавонист.
   *
   * Барои амали система (вазифаи даврӣ, webhook) холӣ аст — `actor` низ
   * `null` мешавад.
   */
  actor_name: string;
  actor_role: string;
  severity: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  occurred_at: ISODateTime;
}

/**
 * Як банди каталоги филтри «Амал» — `GET /audit-events/actions/`.
 *
 * *** ЧАРО МАТН ИН ҶО НЕСТ ***
 * `label_key`/`object_key`/`verb_key` калидҳои ТАРҶУМАанд, ҳамон қарордоди
 * `DocumentKind` ва `EventDefinition`: сарҳад ба забон вобаста нест. Матни
 * ниҳоӣ аз `auditActionLabel` меояд, ки fallback-и сеқабата дорад.
 *
 * *** ЧАРО `code` ХОМ МЕМОНАД ***
 * Маҳз ҳамин сатр ба `?action=` меравад. Филтр мутобиқати ДАҚИҚ мекунад, аз ин
 * рӯ қимат ҳеҷ гоҳ тарҷума намешавад — танҳо матни намоиш.
 */
export interface AuditActionOption {
  code: string;
  label_key: string;
  object_key: string;
  /** Барои коди бе нуқта холӣ мемонад. */
  verb_key: string;
  module: string;
  module_label_key: string;
  /** `false` — код дар реестри backend нест, вале дар журнал ҲАСТ. */
  known: boolean;
  count: number;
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
// Ҳар shape ба як serializer-и мушаххаси backend мувофиқ аст ва маҳз ҳамон
// маҷмӯи майдонҳоро дорад:
//
//   UnitListItem  <- UnitListSerializer   (GET /units/)
//   UnitDetail    <- UnitSerializer       (GET/POST/PATCH /units/{id}/)
//   UnitCreateInput / UnitUpdateInput <- UnitWriteSerializer
//
// ҚОИДА: майдоне, ки API ҲАМЕША бармегардонад, ихтиёрӣ (`?`) НЕСТ. Набудани
// қимат ҳамчун `| null` ифода мешавад, на ҳамчун набудани калид — вагарна UI
// «ҳанӯз бор нашуд»-ро аз «холӣ» фарқ карда наметавонад.

/**
 * Сатри рӯйхати объектҳо (`GET /units/`) — маҳз 32 майдони `UnitListSerializer`.
 *
 * Матни дароз (`sales_note`, `price_note`, `cadastral_number`) ва геометрияи
 * пурра қасдан нестанд — барои онҳо `UnitDetail` гирифта мешавад.
 */
export interface UnitListItem {
  id: UUID;
  project: UUID;
  building: UUID;
  block: UUID | null;
  entrance: UUID | null;
  floor: UUID | null;
  unit_type: UUID | null;
  number: string;
  label: string;
  internal_code: string;
  status: UnitStatus;
  rooms: number;
  bedrooms: number;
  floor_number: number | null;
  total_area: DecimalString | null;
  finishing_type: FinishingType | "";
  view_type: ViewType | "";
  currency: string;
  price_per_m2: DecimalString | null;
  base_price: DecimalString | null;
  discount_amount: DecimalString | null;
  /** Нархи ниҳоӣ баъди тахфиф — маҳз ҳаминро харидор мебинад. */
  final_price: DecimalString | null;
  current_price: DecimalString | null;
  is_featured: boolean;
  is_public: boolean;
  availability_date: ISODate | null;
  reservation_expires_at: ISODateTime | null;
  is_active: boolean;
  archived_at: ISODateTime | null;
  position: number;
  sort_order: number;
  row_version: number;
}

/**
 * Ҷавоби пурраи объект (`UnitSerializer`).
 *
 * `status`, `blocked_reason`, `price_locked_until`, `archived_at` ва майдонҳои
 * ҳисобшаванда (`discount_amount`, `final_price`, `current_price`) дар backend
 * read-only мебошанд — онҳо танҳо тавассути amalҳои махсус (`change-status`,
 * `change-price`, `archive`/`restore`) тағйир меёбанд.
 */
export interface UnitDetail {
  // --- шиносоӣ ---
  id: UUID;
  number: string;
  code: string;
  label: string;
  /** Рамзи дохилии ширкат (аз рақами оммавӣ фарқ мекунад). */
  internal_code: string;
  cadastral_number: string;
  /** Истиноди системаи берунӣ (CRM/1C ва ғ.). */
  external_reference: string;

  // --- иерархия ---
  project: UUID;
  building: UUID;
  block: UUID | null;
  entrance: UUID | null;
  floor: UUID | null;
  unit_type: UUID | null;
  floor_number: number | null;

  // --- ҳолат ---
  status: UnitStatus;
  blocked_reason: string;

  // --- ҳуҷраҳо ---
  rooms: number;
  bedrooms: number;
  bathrooms: number;
  balconies_count: number;

  // --- масоҳат ---
  total_area: DecimalString | null;
  living_area: DecimalString | null;
  kitchen_area: DecimalString | null;
  balcony_area: DecimalString | null;
  terrace_area: DecimalString | null;
  commercial_area: DecimalString | null;
  /** Масоҳати вазндор (балкон бо коэффитсиент) — барои нархгузорӣ. */
  weighted_area: DecimalString | null;
  land_area: DecimalString | null;
  ceiling_height: DecimalString | null;

  // --- хусусиятҳо ---
  orientation: string;
  view: string;
  finishing_type: FinishingType | "";
  condition: UnitCondition | "";
  view_type: ViewType | "";
  is_furnished: boolean;
  is_corner: boolean;
  is_duplex: boolean;
  is_accessible: boolean;
  is_featured: boolean;
  /** Дар каталоги оммавӣ нишон дода шавад? */
  is_public: boolean;

  // --- фурӯш ва дастрасӣ ---
  availability_date: ISODate | null;
  reservation_expires_at: ISODateTime | null;
  sales_note: string;

  // --- нархгузорӣ ---
  currency: string;
  pricing_area_type: PricingAreaType;
  price_per_m2: DecimalString | null;
  base_price: DecimalString | null;
  discount_type: DiscountType;
  discount_value: DecimalString;
  /** Майдони таърихӣ — баробари `discount_value` вақте discount_type=percent. */
  discount_percent: DecimalString;
  discount_amount: DecimalString | null;
  /** Нархи ниҳоӣ баъди тахфиф (манбаи ҳақиқат барои фурӯш). */
  final_price: DecimalString | null;
  current_price: DecimalString | null;
  /** То ин сана нархро тағйир додан мумкин нест. */
  price_locked_until: ISODateTime | null;
  price_note: string;

  // --- медиа ва тартиб ---
  cover_image: UUID | null;
  position: number;
  sort_order: number;

  // --- metadata ---
  is_active: boolean;
  archived_at: ISODateTime | null;
  created_by: UUID | null;
  updated_by: UUID | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Номи кӯҳнаи `UnitDetail` — барои мутобиқати коди мавҷуда нигоҳ дошта шуд. */
export type Unit = UnitDetail;

/**
 * Майдонҳои `UnitWriteSerializer`, ки ҲАМ ҳангоми сохтан ва ҲАМ ҳангоми
 * навсозӣ қабул мешаванд (яъне ҳама ғайр аз нарх).
 *
 * `status` ва `blocked_reason` дар ин ҷо ҚАСДАН нестанд — онҳо танҳо аз
 * `change-status` / `archive` мегузаранд.
 */
export interface UnitWriteFields {
  // --- иерархия ---
  project?: UUID;
  building?: UUID;
  block?: UUID | null;
  entrance?: UUID | null;
  floor?: UUID | null;
  unit_type?: UUID | null;
  floor_number?: number | null;
  // --- шиносоӣ ---
  number?: string;
  code?: string;
  label?: string;
  internal_code?: string;
  cadastral_number?: string;
  external_reference?: string;
  // --- ҳуҷраҳо ---
  rooms?: number;
  bedrooms?: number;
  bathrooms?: number;
  balconies_count?: number;
  // --- масоҳат ---
  total_area?: DecimalString | null;
  living_area?: DecimalString | null;
  kitchen_area?: DecimalString | null;
  balcony_area?: DecimalString | null;
  terrace_area?: DecimalString | null;
  commercial_area?: DecimalString | null;
  weighted_area?: DecimalString | null;
  land_area?: DecimalString | null;
  ceiling_height?: DecimalString | null;
  // --- хусусиятҳо ---
  orientation?: string;
  view?: string;
  finishing_type?: FinishingType | "";
  condition?: UnitCondition | "";
  view_type?: ViewType | "";
  is_furnished?: boolean;
  is_corner?: boolean;
  is_duplex?: boolean;
  is_accessible?: boolean;
  is_featured?: boolean;
  is_public?: boolean;
  // --- фурӯш ва дастрасӣ ---
  availability_date?: ISODate | null;
  /** Бояд дар оянда бошад — вагарна backend 400 бармегардонад. */
  reservation_expires_at?: ISODateTime | null;
  sales_note?: string;
  price_note?: string;
  /** Кадом масоҳат ба `price_per_m2` зарб мешавад. */
  pricing_area_type?: PricingAreaType;
  // --- тартиб ---
  position?: number;
  sort_order?: number;
  is_active?: boolean;
}

/**
 * Майдонҳои нарх — танҳо ҳангоми СОХТАН қабул мешаванд. Ҳангоми навсозӣ онҳо
 * дар serializer read-only мешаванд, бинобар ин дар `UnitUpdateInput` нестанд.
 */
export interface UnitPriceCreateFields {
  currency?: string;
  price_per_m2?: DecimalString | null;
  base_price?: DecimalString | null;
  discount_type?: DiscountType;
  discount_value?: DecimalString | null;
  /** Майдони таърихӣ — баробари `discount_type="percent"`. */
  discount_percent?: DecimalString | null;
}

/** Бадани `POST /units/`. `project`, `building` ва `number` ҳатмӣ мебошанд. */
export interface UnitCreateInput extends UnitWriteFields, UnitPriceCreateFields {
  project: UUID;
  building: UUID;
  number: string;
}

/** Бадани `PATCH /units/{id}/` — БЕ майдонҳои нарх (онҳо read-only мешаванд). */
export type UnitUpdateInput = UnitWriteFields;

/** Номи кӯҳна — ба `UnitCreateInput` ишора мекунад. */
export type UnitWriteBody = UnitCreateInput;

/** Майдонҳои `ChangePriceSerializer` бе `expected_version`. */
export interface UnitChangePriceBody {
  base_price?: DecimalString | null;
  price_per_m2?: DecimalString | null;
  discount_type?: DiscountType | null;
  discount_value?: DecimalString | null;
  /** Майдони таърихӣ — баробари `discount_type="percent"`. */
  discount_percent?: DecimalString | null;
  /** Агар танҳо ин дода шавад, server `base_price`-ро худаш аз масоҳат ҳисоб мекунад. */
  pricing_area_type?: PricingAreaType | null;
  /** Танҳо бо иҷозати `unit.lock_price` — вагарна 403. */
  price_locked_until?: ISODateTime | null;
  reason?: string;
}

/** Бадани пурраи `POST /units/{id}/change-price/` — версия ҲАТМИСТ. */
export interface ChangeUnitPriceInput extends UnitChangePriceBody {
  expected_version: number;
}

export interface UnitReverseSaleBody {
  /** Сабаб ҳатмист. */
  reason: string;
  contract_id?: string;
  cancellation_reference?: string;
  approved_by?: string;
}

/** Бадани пурраи `POST /units/{id}/reverse-sale/`. */
export interface ReverseUnitSaleInput extends UnitReverseSaleBody {
  expected_version: number;
}

/** Бадани пурраи `POST /units/{id}/change-status/`. */
export interface ChangeUnitStatusInput {
  to_status: UnitStatus;
  reason?: string;
  expected_version: number;
}

/** Бадани пурраи `POST /units/{id}/archive/` ва `.../restore/`. */
export interface UnitArchiveInput {
  reason?: string;
  expected_version: number;
}

/** Майдонҳое, ки `ordering` -и `UnitViewSet` қабул мекунад. */
export type UnitOrderingField =
  | "number"
  | "floor_number"
  | "position"
  | "total_area"
  | "price_per_m2"
  | "base_price"
  | "final_price"
  | "availability_date"
  | "created_at"
  | "updated_at";

/** `-` = тартиби камшаванда (айнан мисли DRF). */
export type UnitOrdering = UnitOrderingField | `-${UnitOrderingField}`;

/**
 * Параметрҳои `GET /units/` — маҳз он чизе, ки `UnitFilter` ва `UnitViewSet`
 * дар backend қабул мекунанд. Ҳеҷ параметри бегона ба сервер намеравад.
 *
 * `type` (на `interface`) қасдан аст: танҳо type alias ба `QueryParams`
 * (`Record<string, ...>`) додашаванда мешавад.
 */
export type UnitListFilters = {
  // --- баробарӣ ---
  project?: UUID;
  building?: UUID;
  block?: UUID;
  entrance?: UUID;
  floor?: UUID;
  unit_type?: UUID;
  status?: UnitStatus;
  rooms?: number;
  bedrooms?: number;
  internal_code?: string;
  cadastral_number?: string;
  finishing_type?: FinishingType;
  condition?: UnitCondition;
  view_type?: ViewType;
  pricing_area_type?: PricingAreaType;
  is_featured?: boolean;
  is_public?: boolean;
  is_furnished?: boolean;
  is_corner?: boolean;
  is_duplex?: boolean;
  is_accessible?: boolean;
  is_active?: boolean;
  availability_date?: ISODate;
  // --- диапазонҳо (Decimal ҳамчун сатр меравад) ---
  min_area?: DecimalString;
  max_area?: DecimalString;
  /** Аз рӯи `final_price` филтр мешавад — на аз рӯи `base_price`. */
  min_price?: DecimalString;
  max_price?: DecimalString;
  availability_date_after?: ISODate;
  availability_date_before?: ISODate;
  /** `true` = танҳо онҳое, ки мӯҳлати броншон гузашт. */
  reservation_expired?: boolean;
  // --- ҷустуҷӯ, тартиб, саҳифабандӣ ---
  search?: string;
  ordering?: UnitOrdering;
  /** Пешфарз объектҳои бойгонишуда дар рӯйхат нестанд. */
  include_archived?: boolean;
  page?: number;
  page_size?: number;
};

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

// --- CRM (Phase 3) -----------------------------------------------------------
// Типҳои CRM дар `./crm/*` мемонанд, на дар ин файл: 98 endpoint дар як модул
// файлеро месохт, ки дар он ҳеҷ кас чизе намеёфт, ва ҳар тағйири домен ба
// конфликти merge меовард.
export * from "./crm";
// Типҳои Public Website Foundation (Phase 4.1) — дар `./public-site.ts`.
export * from "./public-site";
// Типҳои каталоги оммавии квартираҳо (Phase 4.5) — дар `./public-apartments.ts`.
export * from "./public-apartments";
// Типҳои идоракунии сохтмон (Phase 5) — папкаи `./construction/`.
// ЭЗОҲ: пас аз `./crm` меистад, зеро `construction/common.ts` типҳои
// базавии ҳамин файлро `import type` мекунад ва тартиби дигар
// `TS2303: Circular definition of import alias` медод.
export * from "./construction";
// Phase 6 — ҳамон қоида: пас аз доменҳои базавӣ.
export * from "./procurement";
export * from "./warehouse";
export * from "./equipment";
// Phase 7 — молияи лоиҳа (`./finance/`). Охирин меистад, зеро
// `finance/common.ts` типҳои базавии ҳамин файлро `import type` мекунад ва
// тартиби дигар ҳамон `TS2303: Circular definition of import alias` медод.
export * from "./finance";
// Phase 8 — қувваи корӣ (`./workforce/`) — ҳамон қоида: пас аз доменҳои
// базавӣ, зеро `workforce/common.ts` типҳои ҳамин файлро `import type`
// мекунад.
export * from "./workforce";
// Phase 9 — портали муштарӣ (`./customerPortal/`). ОХИРИН меистад ва ҳамон
// қоидаро мерос мегирад: `customerPortal/common.ts` типи базавии ҳамин
// файлро (`UUID`) `import type` мекунад.
export * from "./customerPortal";

// Phase 10 — Маркази назорати роҳбарият (`./executive/`). ОХИРИН меистад ва
// ҳамон қоидаро мерос мегирад: `executive/common.ts` типҳои базавии ҳамин
// файлро (`UUID`, `ISODate`, `ISODateTime`, `DecimalString`) `import type`
// мекунад ва тартиби дигар `TS2303: Circular definition of import alias` медод.
export * from "./executive";

// Phase 11 — платформаи SaaS (`./saas/`). ОХИРИН меистад ва ҳамон қоидаро
// мерос мегирад: `saas/common.ts` типҳои базавии ҳамин файлро (`DecimalString`,
// `ISODateTime`) ва `saas/signup.ts` типи `User`-ро `import type` мекунанд.
export * from "./saas";

// Phase 11 — КОНСОЛИ ПЛАТФОРМА (`./platform/`, `/api/v1/platform/**`).
//
// Домени ҶУДО аз `./saas`: `saas` он чизест, ки муштарӣ дар бораи обунаи
// ХУДАШ мебинад, ин ҷо бошад — он чизест, ки соҳиби платформа дар бораи ҲАМАИ
// муштариён мебинад (cross-tenant, бе `X-Company-ID`). Ҳамон қоидаи тартиб:
// `platform/common.ts` типҳои базавии ҳамин файлро `import type` мекунад.
export * from "./platform";

// Phase 12 — МАРКАЗИ ИНТЕГРАТСИЯ (`./integrations/`, `/api/v1/integrations/**`).
//
// Ҳамон қоидаи тартибро мерос мегирад: `integrations/apiKey.ts`
// ва `integrations/webhook.ts` типҳои базавии ҳамин файлро (`UUID`,
// `ISODateTime`) `import type` мекунанд ва тартиби дигар
// `TS2303: Circular definition of import alias` медод.
export * from "./integrations";

// Phase 13 — МАРКАЗИ ҲУҶҶАТ (`./documents/`, `/api/v1/documents/**`).
//
// ОХИРИН меистад — ҳамон сабаби Phase 12: `documents/registry.ts` ва
// `documents/approval.ts` типҳои базавии ҳамин файлро (`UUID`, `ISODate`,
// `ISODateTime`, `DecimalString`) `import type` мекунанд.
//
// Ин домен қабати ФЕДЕРАТСИЯ аст: он ҳеҷ модели наверо тавсиф намекунад, балки
// сояи ҳамаи 25 навъи мавҷударо. Аз ин рӯ ҳеҷ типи он бо типи домени мавҷуда
// (масалан `ConstructionDocument`) бархӯрд намекунад — номҳо ошкоро ҷудоянд
// (`DocumentIndexEntry`, `DocumentKind`).
export * from "./documents";

// Phase 14 — МАРКАЗИ ОГОҲИНОМА (`./notifications/`, `/api/v1/notifications/**`).
//
// ОХИРИН меистад — ҳамон сабаби Phase 12–13: `notifications/notification.ts`
// типҳои базавии ҳамин файлро (`UUID`, `ISODateTime`) `import type` мекунад ва
// тартиби дигар `TS2303: Circular definition of import alias` медод.
//
// Ном бо домени портал бархӯрд НАМЕКУНАД: он ҷо ҳама чиз бо `Portal…` сар
// мешавад (`PortalNotification`), зеро сарҳадҳо ҷудоянд — `/portal/…` ба
// муштарии берунӣ ва `/notifications/…` ба корманди дохилӣ.
export * from "./notifications";

// Phase 17 — МАРКАЗИ РИОЯИ ҚОНУН (`./compliance/`, `/api/v1/compliance/**`).
//
// ОХИРИН меистад — ҳамон сабаби Phase 12–14: `compliance/common.ts`,
// `compliance/export.ts` ва `compliance/deletion.ts` типҳои базавии ҳамин
// файлро (`UUID`, `ISODateTime`) `import type` мекунанд ва тартиби дигар
// `TS2303: Circular definition of import alias` медод.
//
// Бархӯрди ном НЕСТ: домени содироти CRM типҳои худро бо `CRMExport…` эълон
// мекунад, ин ҷо бошад ҳама чиз аз `DataExport…`/`AccountDeletion…` сар
// мешавад — фарқ қасдан аст, зеро ин ду содирот ду сарҳади тамоман ҷудоанд.
export * from "./compliance";
