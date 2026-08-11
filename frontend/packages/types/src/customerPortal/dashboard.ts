// Сарлавҳаи кабинети муштарӣ — `GET /portal/dashboard/` (Phase 9.9, §74).
//
// *** САРЧАШМАИ ҲАҚИҚАТ ***
// `backend/apps/portal/serializers_portal_handover.py` (блоки «Сарлавҳа») ва
// `backend/apps/portal/services_dashboard.py`.
//
// *** ЯК ДАРХОСТ, НА ҲАФТТО ***
// Саҳифаи аввал ҳафт блок дорад. То мавҷи 9.9 он ҳафт дархости алоҳида
// мекард: тавозун, шартномаҳо, ҳуҷҷатҳо, пешрафт ва СЕ дархост барои
// шумурдани муроҷиатҳои кушода. Ҳоло backend ҳамаашро дар як ҷавоб медиҳад —
// ва ин на танҳо тезтар аст: ҳар дархост дарвозаи ҷудогонаи амниятӣ дошт ва
// маҳз дарвозаи фаромӯшшуда сӯрохи навбатӣ мешуд.
//
// *** ҲЕҶ ЧИЗ ДАР БРАУЗЕР ҲИСОБ НАМЕШАВАД (§42) ***
// `count`, `open_count`, `unread_count`, `outstanding`, `overall_percent` —
// ҳамааш аз СЕРВЕР меояд. Барои он ки клиент ҳисоб кунад, ба ӯ маълумоти ХОМ
// додан лозим меомад — маҳз ҳамон чизе, ки §75 манъ мекунад.
//
// *** ЧИ ДАР ҶАВОБ ҲЕҶ ГОҲ НЕСТ ***
// `margin`, `budget`, `cost`, `supplier`, `contractor`, `worker`,
// `internal_note`, `lead_score`, `defect` — рӯйхати ОШКОРИ
// `FORBIDDEN_DASHBOARD_KEYS`-и backend. Ин ҷо ҳам ҳамон қоида: чунин калид
// ТИП надорад, бинобар ин ҳеҷ саҳифа онро render карда наметавонад (§81).

import type { DecimalString, ISODate, ISODateTime, UUID } from "../index";
import type {
  CustomerHandoverAppointment,
  HandoverStatus,
} from "./handover";
import type { PropertyLinkStatus, PropertyRole } from "./property";

/** Сатри «квартираи ман» дар сарлавҳа — `PortalDashboardPropertyRowSerializer`. */
export interface CustomerDashboardPropertyRow {
  id: UUID;
  project_name: string;
  unit_number: string;
  status: PropertyLinkStatus;
  role: PropertyRole;
}

/**
 * Блоки «Квартираи ман» — `PortalDashboardPropertySerializer`.
 *
 * `primary` объекти ПЕШФАРЗ аст (аввалин алоқаи фаъол аз рӯи санаи сохт).
 * Муштарӣ метавонад чанд квартира дошта бошад ва `items` ҳамаашро медиҳад,
 * вале сарлавҳа якеро ҳамчун асосӣ нишон медиҳад.
 */
export interface CustomerDashboardProperty {
  primary: CustomerDashboardPropertyRow | null;
  items: CustomerDashboardPropertyRow[];
  count: number;
}

/**
 * Блоки молиявӣ — `PortalDashboardFinanceSerializer`.
 *
 * ҲАМОН функсияи `GET /portal/balance/` дар backend: ду ҷавоби гуногун ба
 * як савол вуҷуд надорад. Ҳамаи маблағҳо САТРи Decimal-анд.
 */
export interface CustomerDashboardFinance {
  currency: string;
  contract_value: DecimalString;
  paid: DecimalString;
  outstanding: DecimalString;
  overdue: DecimalString;
  next_due_date: ISODate | null;
  next_due_amount: DecimalString | null;
}

/** Навсозии охирини НАШРШУДА — `PortalDashboardProgressUpdateSerializer`. */
export interface CustomerDashboardProgressUpdate {
  id: UUID;
  title: string;
  as_of_date: ISODate;
}

/**
 * Блоки «Рафти сохтмон» — `PortalDashboardProgressSerializer`.
 *
 * `overall_percent` САТР аст (қимати snapshot-и ЯХКАРДА), на адад:
 * `parseFloat` дақиқии рақами тасдиқкардаи ширкатро гум мекунад.
 */
export interface CustomerDashboardProgress {
  overall_percent: DecimalString | null;
  latest_update: CustomerDashboardProgressUpdate | null;
}

/** Сатри ҳуҷҷат дар сарлавҳа — `PortalDashboardDocumentRowSerializer`. */
export interface CustomerDashboardDocumentRow {
  id: UUID;
  title: string;
  document_type: string;
  issued_at: ISODate | null;
  created_at: ISODateTime;
}

/**
 * Блоки ҳуҷҷатҳо — `PortalDashboardDocumentsSerializer`.
 *
 * `recent` то 5 сатр (`RECENT_DOCUMENTS_LIMIT`-и backend);
 * `requires_action_count` шумораи ҳуҷҷатҳои `customer_required` аст — маҳз
 * онҳо аз харидор амал талаб мекунанд.
 */
export interface CustomerDashboardDocuments {
  recent: CustomerDashboardDocumentRow[];
  requires_action_count: number;
}

/** Блоки муроҷиатҳо — `PortalDashboardRequestsSerializer`. */
export interface CustomerDashboardRequests {
  open_count: number;
  unread_count: number;
}

/**
 * Блоки «Ҳолати қабул» — `PortalDashboardHandoverSerializer`.
 *
 * Агар раванди ФАЪОЛи супоридан набошад, backend `{id: null, status: null,
 * readiness: false, appointment: null, blockers_count: 0}` медиҳад — на
 * объекти набуда. Аз ин рӯ `status === null` маънои «ҳанӯз оғоз нашуд»-ро
 * дорад, на «маълумот нест».
 */
export interface CustomerDashboardHandover {
  id: UUID | null;
  status: HandoverStatus | null;
  readiness: boolean;
  appointment: CustomerHandoverAppointment | null;
  blockers_count: number;
}

/** Блоки огоҳиномаҳо — `PortalDashboardNotificationsSerializer`. */
export interface CustomerDashboardNotifications {
  unread_count: number;
}

/**
 * Ҷавоби пурраи `GET /portal/dashboard/` — `PortalDashboardSerializer`.
 *
 * Ҳафт калид, ҳамон тартиби §74. Ҷавоб саҳифабандӣ НАМЕШАВАД: ин объекти
 * ЯГОНА аст, на рӯйхат.
 */
export interface CustomerDashboard {
  property: CustomerDashboardProperty;
  finance: CustomerDashboardFinance;
  progress: CustomerDashboardProgress;
  documents: CustomerDashboardDocuments;
  requests: CustomerDashboardRequests;
  handover: CustomerDashboardHandover;
  notifications: CustomerDashboardNotifications;
}

// =============================================================================
// Сарҳади КОРМАНД — `GET /customers/{id}/timeline/` (§77)
// =============================================================================

/**
 * Як сатри timeline-и муштарӣ — `CustomerTimelineRowSerializer`.
 *
 * Манбаъ ҷадвалҳои ДОМЕНанд, на `AuditEvent`: сабти аудит техникист ва
 * `old_values`-и он метавонад ёддошти дохилиро дар бар гирад. Ҷавоб
 * саҳифабандӣ намешавад — то 100 сатр (`TIMELINE_LIMIT`).
 */
export interface StaffCustomerTimelineRow {
  /** `contract` | `payment` | `document` | `request` | `handover` | `warranty`. */
  kind: string;
  at: ISODateTime;
  title: string;
  /** Рақами ҳуҷҷат — то корманд онро зуд ёбад. */
  reference: string;
  status: string;
  entity_id: UUID;
}
