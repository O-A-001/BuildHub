// Супоридани квартира (handover) — Phase 9.8.
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_handover.py` (сарҳади МУШТАРӢ),
// `backend/apps/portal/serializers_staff_handover.py` (сарҳади КОРМАНД) ва
// `backend/apps/portal/models_handover.py` (ҳамаи `TextChoices`).
//
// *** ЧАРО ДУ ГУРӮҲИ ТИП, НА ЯК ***
// Backend барои ҳамин домен ДУ файли serializer дорад ва ин қасдан аст:
// корманд `note`, `blockers_snapshot`, `construction_defect` ва масъулро
// мебинад, харидор — не. Агар frontend як типи «умумӣ» месохт, ҳар саҳифаи
// портал имконияти render кардани майдони дохилиро мегирифт. Ин ҷо ду
// оила аст ва номи онҳо ошкоро мегӯяд, ки кадомаш кист: `Customer*` —
// сарҳади харидор, `Staff*` — мизи кории корманд.
//
// *** ЧИ БА МУШТАРӢ ҲЕҶ ГОҲ НАМЕБАРОЯД ***
// `note` (ёддошти дохилии супоридан), `blockers_snapshot` (матни blocker
// барои корманд навишта шудааст ва метавонад ҷузъиёти дохилӣ дошта бошад —
// муштарӣ танҳо ШУМОРАи онро мебинад), `construction_defect` (ID-и нуқси
// Phase 5), `checked_by`/`staff` ва ҳар як `visibility`. Набудани ТИП роҳи
// тасодуфан render карданро мебандад (§81).

import type { ISODateTime, UUID } from "../index";
// ``warranty.ts`` ба ин файл вобастагӣ НАДОРАД (танҳо ба ``../index``),
// бинобар ин ин самти import даврӣ намешавад — ҳамон қарори
// ``models_handover.py`` дар backend.
import type { WarrantyType } from "./warranty";

// =============================================================================
// Enum-ҳо — `models_handover.py`
// =============================================================================

/**
 * Ҳолати раванди супоридан — `HandoverStatus` (11 ҳолат).
 *
 * ТАРТИБ ҳамон тартиби Python аст. Ҳеҷ яке аз ин кодҳо ба экран намебарояд:
 * луғати `@buildhub/i18n` онҳоро ба ҷумлаи фаҳмо табдил медиҳад (§96) —
 * `ready_for_acceptance` барои харидор «Барои қабул омода аст» мешавад, на
 * истилоҳи дохилии раванд.
 */
export const HANDOVER_STATUSES = [
  "not_ready",
  "preparing",
  "ready",
  "scheduled",
  "inspection_in_progress",
  "issues_found",
  "awaiting_resolution",
  "ready_for_acceptance",
  "accepted",
  "completed",
  "cancelled",
] as const;

export type HandoverStatus = (typeof HANDOVER_STATUSES)[number];

/** Ҳолати вохӯрии супоридан — `HandoverAppointmentStatus`. */
export const HANDOVER_APPOINTMENT_STATUSES = [
  "proposed",
  "confirmed",
  "rescheduled",
  "completed",
  "cancelled",
] as const;

export type HandoverAppointmentStatus = (typeof HANDOVER_APPOINTMENT_STATUSES)[number];

/** Натиҷаи як сатри рӯйхати санҷиш — `HandoverChecklistItemResult`. */
export const HANDOVER_CHECKLIST_RESULTS = ["pending", "ok", "issue", "not_applicable"] as const;

export type HandoverChecklistResult = (typeof HANDOVER_CHECKLIST_RESULTS)[number];

/** Навъи ҳуҷҷати санади супоридан — `HandoverDocumentType`. */
export const HANDOVER_DOCUMENT_TYPES = [
  "handover_act",
  "keys_receipt",
  "technical_passport",
  "meter_readings",
  "warranty",
  "other",
] as const;

export type HandoverDocumentType = (typeof HANDOVER_DOCUMENT_TYPES)[number];

/** Кӣ нуқсро хабар дод — `HandoverDefectReporter`. */
export const HANDOVER_DEFECT_REPORTERS = ["customer", "staff"] as const;

export type HandoverDefectReporter = (typeof HANDOVER_DEFECT_REPORTERS)[number];

/** Сиёсати пардохти супоридан — `HandoverPaymentPolicy`. */
export const HANDOVER_PAYMENT_POLICIES = ["none", "no_overdue", "fully_paid"] as const;

export type HandoverPaymentPolicy = (typeof HANDOVER_PAYMENT_POLICIES)[number];

/**
 * Кодҳои blocker-и дарвозаи омодагӣ (`evaluate_handover_readiness`).
 *
 * *** ЧАРО ИН РӮЙХАТ ДАР ТИПҲОИ МУШТАРӢ ҲАСТ, ВАЛЕ ДАР ҶАВОБИ ПОРТАЛ НЕ ***
 * Backend ба муштарӣ танҳо `blockers_count` медиҳад: матни blocker барои
 * КОРМАНД навишта шудааст («нуқси кушода: 3») ва метавонад ҷузъиёти дохилиро
 * ошкор кунад. Худи КОД бошад бехатар аст ва мизи кории корманд (`readiness`)
 * онро бармегардонад — бинобар ин рӯйхат ин ҷо ЯГОНА манбаи ном мемонад ва
 * луғати i18n барои ҳар код ҷумлаи фаҳмо дорад. Ҳеҷ ҷо коди хом render
 * намешавад.
 */
export const HANDOVER_BLOCKER_CODES = [
  "contract_missing",
  "payment_outstanding",
  "payment_overdue",
  "construction_not_ready",
  "documents_missing",
  "open_defects",
] as const;

export type HandoverBlockerCode = (typeof HANDOVER_BLOCKER_CODES)[number];

/**
 * Ҳолатҳое, ки раванд ҳанӯз ба ХОТИМА нарасидааст.
 *
 * Ҳамон қоидаи `OPEN_REQUEST_STATUSES`: ҳар экран набояд рӯйхати худро
 * созад. Сарчашма — `ACTIVE_HANDOVER_STATUSES`-и backend
 * (`HandoverStatus.values` минус ҳолатҳои хотима).
 */
export const ACTIVE_HANDOVER_STATUSES: readonly HandoverStatus[] = [
  "not_ready",
  "preparing",
  "ready",
  "scheduled",
  "inspection_in_progress",
  "issues_found",
  "awaiting_resolution",
  "ready_for_acceptance",
  "accepted",
];

// =============================================================================
// Сарҳади МУШТАРӢ — `/portal/handover/`
// =============================================================================

/**
 * Вохӯрии супоридан дар сарҳади муштарӣ —
 * `PortalHandoverAppointmentSerializer`.
 *
 * `staff` ва `note` ин ҷо НЕСТАНД: номи корманди масъул ва ёддошти дохилӣ
 * ба саволи «кай меоем» чизе илова намекунанд.
 */
export interface CustomerHandoverAppointment {
  id: UUID;
  scheduled_at: ISODateTime;
  location: string;
  status: HandoverAppointmentStatus;
}

/**
 * Проексияи БЕХАТАРи нуқс — `PortalHandoverDefectSerializer`.
 *
 * Калид `status` аст, на `status_cache`: муштарӣ набояд донад, ки ин кэши
 * сатри домени дигар аст. `construction_defect`, масъул ва ёддошти дохилӣ
 * умуман намебароянд.
 */
export interface CustomerHandoverDefect {
  id: UUID;
  title: string;
  description: string;
  reported_by_kind: HandoverDefectReporter;
  /** Ҳолати нуқси ВОҚЕӢ (домени сохтмон) ҳамчун сатри озод. */
  status: string;
  is_open: boolean;
  created_at: ISODateTime;
  resolved_at: ISODateTime | null;
}

/** Сатри рӯйхати санҷиш — `PortalHandoverChecklistItemSerializer`. */
export interface CustomerHandoverChecklistItem {
  id: UUID;
  title: string;
  result: HandoverChecklistResult;
  /** Нишондоди ҳисобак (об, барқ) ҳамчун МАТН — на адад. */
  reading_value: string;
  sort_order: number;
}

/**
 * Ҳуҷҷати супоридан барои муштарӣ — `PortalHandoverDocumentSerializer`.
 *
 * `file`/`visibility` ин ҷо нестанд: queryset-и backend аллакай танҳо
 * ҳуҷҷатҳои НАМОЁНро медиҳад, ва боргирӣ аз бахши умумии «Ҳуҷҷатҳо»
 * меравад.
 */
export interface CustomerHandoverDocument {
  id: UUID;
  title: string;
  document_type: HandoverDocumentType;
  created_at: ISODateTime;
}

/**
 * Сатри рӯйхати «супоридани ман» — `PortalHandoverListSerializer`.
 *
 * `blockers_count` ШУМОРА аст, на рӯйхат — ниг. эзоҳи
 * `HANDOVER_BLOCKER_CODES`.
 */
export interface CustomerHandoverListItem {
  id: UUID;
  handover_number: string;
  status: HandoverStatus;
  /** Ҳамаи дарвозаҳо кушода ва санҷиш гузаронида шудааст. */
  readiness: boolean;
  blockers_count: number;
  property_id: UUID | null;
  unit_number: string;
  project_name: string;
  appointment: CustomerHandoverAppointment | null;
  accepted_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  created_at: ISODateTime;
  /** Барои `accept/` ҲАТМист (optimistic locking). */
  row_version: number;
}

/** Тафсилоти супоридан — `PortalHandoverDetailSerializer`. */
export interface CustomerHandoverDetail extends CustomerHandoverListItem {
  checklist: CustomerHandoverChecklistItem[];
  defects: CustomerHandoverDefect[];
  documents: CustomerHandoverDocument[];
  /** Оё ХУДИ харидор аллакай қабул кардааст. */
  accepted_by_customer: boolean;
  accepted_by_staff: boolean;
}

/**
 * Бадани `POST /portal/handover/{id}/accept/` —
 * `PortalHandoverAcceptSerializer` БЕ `expected_version` (онро
 * `http.withVersion` мегузорад).
 *
 * Ин ЯГОНА амали харидор дар тамоми раванд аст: ҳамаи гузаришҳои дигар
 * қарори ширкатанд. Дархости ДУЮМИ ҳамон харидор 409 бо коди
 * `customer_handover_already_accepted` мегирад — UI онро ҳамчун «шумо
 * аллакай қабул кардаед» менависад, на ҳамчун хатои техникӣ.
 */
export interface CustomerHandoverAcceptBody {
  note?: string;
}

/** Филтрҳои `GET /portal/handover/` (`filterset_fields`-и viewset). */
export interface CustomerHandoverFilters {
  status?: HandoverStatus;
  /** `created_at` ё `status` (бо `-` барои тартиби баръакс). */
  ordering?: string;
  page?: number;
  page_size?: number;
}

// =============================================================================
// Сарҳади КОРМАНД — `/customers/handovers/`
// =============================================================================

/** Вохӯрӣ барои корманд — `HandoverAppointmentSerializer.Meta.fields`. */
export interface StaffHandoverAppointment {
  id: UUID;
  handover: UUID;
  scheduled_at: ISODateTime;
  location: string;
  staff: UUID | null;
  status: HandoverAppointmentStatus;
  note: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Сатри рӯйхат барои корманд — `HandoverChecklistItemSerializer.Meta.fields`. */
export interface StaffHandoverChecklistItem {
  id: UUID;
  checklist: UUID;
  key: string;
  title: string;
  sort_order: number;
  result: HandoverChecklistResult;
  requires_reading: boolean;
  reading_value: string;
  note: string;
  checked_by: UUID | null;
  checked_at: ISODateTime | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Ҳолати ШАБЛОН нисбат ба як раванди супоридан.
 *
 * *** ЧАРО СЕ ҲОЛАТ, НА РӮЙХАТИ ХОЛӢ ***
 * `missing` («шаблон умуман нест») ва `empty` («шаблон ҳаст, вале банд
 * надорад») ҳарду `items: []` медиҳанд, вале ду камбудии ГУНОГУНанд ва ду
 * амали гуногун мехоҳанд: аввалӣ — «шаблон созед», дуюмӣ — «ба шаблон банд
 * илова кунед». Рӯйхати холии хомӯшона ҳарду сабабро пинҳон мекард.
 */
export type StaffHandoverTemplateState = "missing" | "empty" | "ready";

export const STAFF_HANDOVER_TEMPLATE_STATES: readonly StaffHandoverTemplateState[] = [
  "missing",
  "empty",
  "ready",
] as const;

/** Рӯйхати санҷиш — `HandoverChecklistSerializer.Meta.fields`. */
export interface StaffHandoverChecklist {
  id: UUID;
  handover: UUID;
  template: UUID | null;
  template_name: string;
  template_state: StaffHandoverTemplateState;
  completed_at: ISODateTime | null;
  items: StaffHandoverChecklistItem[];
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Ҷавоби `GET …/checklist/`, вақте рӯйхат ҳанӯз сохта НАШУДААСТ.
 *
 * Backend дар ин ҳолат `{"detail": null, "items": []}` медиҳад, на 404: барои
 * корманд «рӯйхат ҳанӯз нест» ҳолати ОДДИИ кор аст, на хато. `template_state`
 * ПЕШАКӢ мегӯяд, ки пахши «Сохтан» чӣ медиҳад — вагарна корманд танҳо баъд аз
 * сохтан мефаҳмид, ки рӯйхат холӣ мебарояд.
 */
export interface StaffHandoverChecklistMissing {
  detail: null;
  items: never[];
  template_state: StaffHandoverTemplateState;
  template: UUID | null;
  template_name: string;
}

// =============================================================================
// Шаблони рӯйхати санҷиш — `/customers/handover-templates/`
// =============================================================================

/** Банди шаблон — `HandoverChecklistTemplateItemSerializer.Meta.fields`. */
export interface StaffHandoverTemplateItem {
  id: UUID;
  template: UUID;
  key: string;
  title: string;
  sort_order: number;
  requires_reading: boolean;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Шаблон — `HandoverChecklistTemplateSerializer.Meta.fields`. */
export interface StaffHandoverTemplate {
  id: UUID;
  name: string;
  code: string;
  description: string;
  /** `null` = доираи ШИРКАТ; вагарна ТАНҲО ҳамин лоиҳа. */
  project: UUID | null;
  project_name: string;
  is_default: boolean;
  is_active: boolean;
  items: StaffHandoverTemplateItem[];
  items_count: number;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

export interface StaffHandoverTemplateCreateBody {
  name: string;
  code: string;
  description?: string;
  project?: UUID | null;
  is_default?: boolean;
  is_active?: boolean;
}

/** `PATCH` — ҳар майдон ихтиёрӣ; `expected_version` аз `http.withVersion`. */
export interface StaffHandoverTemplateUpdateBody {
  name?: string;
  code?: string;
  description?: string;
  project?: UUID | null;
  is_default?: boolean;
  is_active?: boolean;
}

export interface StaffHandoverTemplateItemCreateBody {
  template: UUID;
  key: string;
  title: string;
  /** Бе қимат банд ба ОХИРи рӯйхат меафтад (қарори backend). */
  sort_order?: number | null;
  requires_reading?: boolean;
}

export interface StaffHandoverTemplateItemUpdateBody {
  key?: string;
  title?: string;
  sort_order?: number;
  requires_reading?: boolean;
}

/**
 * Як сатри тартиб. `expected_version`-и ХУДИ банд ҳатмист — ҳамон қарордоди
 * `public-floors/reorder`: тартиб додани рӯйхате, ки дар браузери дигар
 * аллакай тағйир ёфтааст, 409 мегирад, на «кӣ охирин навишт, ҳамон ғолиб».
 */
export interface StaffHandoverTemplateReorderItem {
  item: UUID;
  sort_order: number;
  expected_version: number;
}

export interface StaffHandoverTemplateReorderBody {
  items: StaffHandoverTemplateReorderItem[];
}

/** Филтрҳои `GET /customers/handover-templates/`. */
export interface StaffHandoverTemplateFilters {
  project?: UUID;
  is_active?: boolean;
  is_default?: boolean;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

/** Ҳарду шакли ҷавоби `checklist/` дар як тип. */
export type StaffHandoverChecklistResponse =
  | StaffHandoverChecklist
  | StaffHandoverChecklistMissing;

/** Нуқс барои корманд — `HandoverDefectSerializer.Meta.fields`. */
export interface StaffHandoverDefect {
  id: UUID;
  handover: UUID;
  checklist_item: UUID | null;
  construction_defect: UUID | null;
  title: string;
  description: string;
  reported_by_kind: HandoverDefectReporter;
  status_cache: string;
  resolved_at: ISODateTime | null;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Ҳуҷҷат барои корманд — `HandoverDocumentSerializer.Meta.fields`. */
export interface StaffHandoverDocument {
  id: UUID;
  handover: UUID;
  file: UUID;
  file_name: string;
  document_type: HandoverDocumentType;
  visibility: string;
  title: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Санади қабули ДУТАРАФА — `HandoverAcceptanceSerializer.Meta.fields`. */
export interface StaffHandoverAcceptance {
  id: UUID;
  handover: UUID;
  accepted_by_customer: boolean;
  accepted_by_customer_at: ISODateTime | null;
  accepted_by_customer_user: UUID | null;
  accepted_by_staff: boolean;
  accepted_by_staff_at: ISODateTime | null;
  accepted_by_staff_user: UUID | null;
  signed_document: UUID | null;
  note: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Раванди супоридан барои корманд — `PropertyHandoverSerializer.Meta.fields`. */
export interface StaffPropertyHandover {
  id: UUID;
  customer: UUID;
  customer_number: string;
  property: UUID;
  unit_number: string;
  handover_number: string;
  status: HandoverStatus;
  readiness_checked_at: ISODateTime | null;
  /** Матни blocker барои КОРМАНД — ба портал ҳеҷ гоҳ намеравад. */
  blockers_snapshot: StaffHandoverBlocker[];
  accepted_at: ISODateTime | null;
  completed_at: ISODateTime | null;
  cancel_reason: string;
  note: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/** Як blocker — `HandoverReadinessBlockerSerializer`. */
export interface StaffHandoverBlocker {
  /** Код барои МИЗОҶ (тарҷума ва амали пешниҳодшаванда). */
  code: string;
  /** Матн барои КОРМАНД — ба саҳифаи муштарӣ намебарояд. */
  message: string;
}

/** Натиҷаи `GET …/{id}/readiness/` — `HandoverReadinessSerializer`. */
export interface StaffHandoverReadiness {
  ready: boolean;
  blockers: StaffHandoverBlocker[];
  warnings: StaffHandoverBlocker[];
}

/** Бадани `POST /customers/handovers/` — `PropertyHandoverCreateSerializer`. */
export interface StaffHandoverCreateBody {
  property: UUID;
  note?: string;
}

/** Бадани `PATCH …/{id}/` — `PropertyHandoverUpdateSerializer.Meta.fields`. */
export interface StaffHandoverUpdateBody {
  note?: string;
}

/** Бадани `POST …/transition/` — БЕ `expected_version`. */
export interface StaffHandoverTransitionBody {
  to_status: HandoverStatus;
  reason?: string;
}

/** Бадани `POST …/schedule/` — БЕ `expected_version`. */
export interface StaffHandoverScheduleBody {
  scheduled_at: ISODateTime;
  location?: string;
  staff?: UUID | null;
  note?: string;
}

/** Бадани `POST …/accept/`-и КОРМАНД — БЕ `expected_version`. */
export interface StaffHandoverAcceptBody {
  signed_document?: UUID | null;
  note?: string;
}

/** Бадани `POST …/checklist/` БЕ `item` — рӯйхатро месозад. */
export interface StaffHandoverChecklistCreateBody {
  template?: UUID | null;
}

/** Бадани `POST …/checklist/` БО `item` — натиҷаи як сатрро мегузорад. */
export interface StaffHandoverChecklistItemUpdateBody {
  item: UUID;
  result: HandoverChecklistResult;
  reading_value?: string;
  note?: string;
}

/** Бадани `POST …/defects/` — `HandoverDefectCreateSerializer`. */
export interface StaffHandoverDefectCreateBody {
  title: string;
  description?: string;
  checklist_item?: UUID | null;
  reported_by_kind?: HandoverDefectReporter;
  severity?: string;
}

/** Бадани `POST …/documents/` — `HandoverDocumentCreateSerializer`. */
export interface StaffHandoverDocumentCreateBody {
  file: UUID;
  document_type?: HandoverDocumentType;
  visibility?: string;
  title?: string;
}

/**
 * Сиёсати супоридани ширкат — `PortalHandoverPolicySerializer.Meta.fields`.
 *
 * *** ЧАРО `progress_threshold_percent` РАҚАМ АСТ, НА `DecimalString` ***
 * Дар backend он `PositiveSmallIntegerField` аст (0..100 бо
 * `CheckConstraint`), на `DecimalField`. То ин мавҷ ин интерфейс ҳеҷ
 * даъваткунанда надошт (модел endpoint надошт) ва хатогии навъ нонамоён буд.
 *
 * *** ЧАРО ЧОР МАЙДОНИ КАФОЛАТ ИН ҶО ҲАСТАНД ***
 * `PortalHandoverPolicy` ҳам дарвозаи супоридан ва ҳам давраи кафолати
 * ХУДКОРро (`services_warranty.start_warranty_for_handover`) идора мекунад.
 * Ҷудо кардани онҳо ба ду сохт маънои ду `PATCH`-и алоҳида ба ЯК сатрро дошт
 * — яъне ду `row_version` барои як қулф.
 */
export interface StaffHandoverPolicy {
  id: UUID;
  payment_policy: HandoverPaymentPolicy;
  /** Фоизи БУТУН 0..100; `0` дарвозаи сохтмонро ПУРРА хомӯш мекунад. */
  progress_threshold_percent: number;
  require_contract_documents: boolean;
  block_on_open_defects: boolean;
  auto_start_warranty: boolean;
  warranty_months: number;
  warranty_type: WarrantyType;
  warranty_terms: string;
  archived_at: ISODateTime | null;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Бадани `PATCH /customers/handover-policy/{id}/` — БЕ `expected_version`
 * (онро `http.withVersion` илова мекунад, ҳамон қарордоди дигар mutation-ҳо).
 */
export interface StaffHandoverPolicyUpdateBody {
  payment_policy?: HandoverPaymentPolicy;
  progress_threshold_percent?: number;
  require_contract_documents?: boolean;
  block_on_open_defects?: boolean;
  auto_start_warranty?: boolean;
  warranty_months?: number;
  warranty_type?: WarrantyType;
  warranty_terms?: string;
}

/** Филтрҳои `GET /customers/handovers/`. */
export interface StaffHandoverFilters {
  status?: HandoverStatus;
  customer?: UUID;
  property?: UUID;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}
