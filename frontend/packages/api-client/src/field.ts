// API-и BuildHub Field (Phase 15) — `/api/v1/field/…`.
//
// =============================================================================
// *** ЧАРО ИН МОДУЛ УМУМАН ЛОЗИМ ШУД ***
// =============================================================================
//
// `GET /field/today/` аз рӯзи Phase 15 ҲАСТ ва ҳашт бахши рӯзи корбарро дар ЯК
// ҷавоб медиҳад. Вале ин пакет методи он надошт, ва аз ин рӯ экрани оғозии PWA
// ҳамон маълумотро аз API-и ДОМЕН ҷамъ мекард: се дархост ба ҷои як, ва аз
// ҳашт бахш танҳо ду нишон дода мешуд — на аз рӯи иҷозат, балки аз он сабаб,
// ки ҳисоби «сменаи ман» аз мизоҷ УМУМАН имконнопазир аст (`WorkerViewSet`
// филтри `user` надорад). Ҳамин файл он қарзро мебандад.
//
// =============================================================================
// *** ЧАРО ФАЙЛИ ҶУДО ВА ЧАРО ҚАРОРДОДИ ТАНГИ HTTP ***
// =============================================================================
//
// Ҳамон нақшаи `./office-settings.ts` ва `./unit-public.ts`: домен ба
// interface-и ТАНГИ HTTP вобаста аст, на ба класси `ApiClient`. Ин файл ҳеҷ
// гоҳ сарлавҳа, refresh ё envelope-и хаторо намебинад.
//
// Фарқи ошкор аз `office-settings.ts`: он ҷо волидайн (`publicSite`) ҳаст ва
// `index.ts` тамоман даст нахӯрд. Модули `field` волидайн НАДОРАД, бинобар ин
// як сатри воридот ва як хосият дар `index.ts` ноилоҷ аст — ва он ҷо ТАНҲО
// илова мешавад.
//
// =============================================================================
// *** ЧАРО ҲАМАИ БАХШҲО ИХТИЁРӢ ҲАСТАНД ***
// =============================================================================
//
// Ин камбудии тип нест, балки худи қарордоди сарҳад: бахше, ки корбар ҳаққи
// дидан надорад ё плани ширкат намедиҳад, дар ҷавоб УМУМАН НЕСТ — 403 дода
// НАМЕШАВАД (ниг. `apps/field/serializers.py`). Эълони «ҳамеша ҳаст» ба мизоҷ
// ваъдаи бардурӯғ медод ва аввалин прораби бе иҷозати анбор хатои `undefined`
// мегирифт.
//
// Рӯйхати `sections` маҳз барои ҳамин дар ҷавоб ҳаст: мизоҷ набудани калидро
// ТАХМИН намекунад, балки номи бахшҳои мавҷударо МЕХОНАД.

import type { UUID } from "@buildhub/types";
import type { QueryParams } from "./index";

/** Амалиётҳои HTTP, ки модули майдонӣ лозим дорад — танҳо хониш. */
export interface FieldHttp {
  get<T>(path: string, params?: QueryParams): Promise<T>;
}

const TODAY = "/field/today/";

/**
 * Кодҳои бахшҳо бо тартиби НАМОИШ — айнан `services_today.SECTION_CODES`.
 *
 * Тартиб маънодор аст ва аз backend такрор мешавад, на ихтироъ: смена аввал
 * меояд, зеро прораб пеш аз ҳама «ман дар объект ҳастам ё не»-ро мебинад.
 */
export const FIELD_TODAY_SECTION_CODES = [
  "shift",
  "tasks",
  "inspections",
  "defects",
  "deliveries",
  "equipment",
  "notifications",
  "approvals",
] as const;

export type FieldTodaySectionCode = (typeof FIELD_TODAY_SECTION_CODES)[number];

/** Ишора ба лоиҳа — ҳар банди ҳар бахш онро дорад. */
export interface FieldProjectRef {
  project_id: string;
  project_code: string;
  project_name: string;
}

export interface FieldShift extends FieldProjectRef {
  id: string;
  status: string;
  planned_start: string;
  planned_end: string;
  template_name: string;
}

export interface FieldAttendance extends FieldProjectRef {
  id: string;
  status: string;
  check_in: string | null;
  check_out: string | null;
  late_minutes: number;
  worked_minutes: number;
}

export interface FieldShiftSection {
  /** `null` = корбар профили кадрӣ НАДОРАД. Ин «иҷозат нест» НЕСТ. */
  worker_id: string | null;
  shift: FieldShift | null;
  attendance: FieldAttendance | null;
  checked_in: boolean;
}

export interface FieldTask extends FieldProjectRef {
  id: string;
  title: string;
  status: string;
  priority: string;
  planned_end_date: string | null;
  progress_percent: string;
  is_overdue: boolean;
}

export interface FieldTaskSection {
  total: number;
  overdue: number;
  items: FieldTask[];
}

export interface FieldInspection extends FieldProjectRef {
  id: string;
  title: string;
  inspection_type: string;
  status: string;
  scheduled_at: string | null;
}

export interface FieldInspectionSection {
  total: number;
  items: FieldInspection[];
}

export interface FieldDefect extends FieldProjectRef {
  id: string;
  short_code: string;
  title: string;
  status: string;
  severity: string;
  priority: string;
  due_date: string | null;
  is_overdue: boolean;
}

export interface FieldDefectSection {
  total: number;
  overdue: number;
  items: FieldDefect[];
}

export interface FieldDelivery extends FieldProjectRef {
  id: string;
  number: string;
  status: string;
  warehouse_id: string;
  warehouse_name: string;
}

export interface FieldDeliverySection {
  total: number;
  items: FieldDelivery[];
}

export interface FieldEquipmentAssignment extends FieldProjectRef {
  id: string;
  status: string;
  equipment_id: string;
  equipment_code: string;
  equipment_name: string;
  expected_return_at: string | null;
}

export interface FieldEquipmentSection {
  total: number;
  overdue: number;
  items: FieldEquipmentAssignment[];
}

export interface FieldNotificationSection {
  unread: number;
}

export interface FieldApproval {
  kind: string;
  module: string;
  document_id: UUID;
  title: string;
  requested_at: string;
  overdue: boolean;
  can_decide: boolean;
  url: string;
}

export interface FieldApprovalSection {
  total: number;
  overdue: number;
  items: FieldApproval[];
}

/**
 * Ҷавоби `GET /field/today/`.
 *
 * Ҳар бахш ихтиёрӣ аст — ниг. сарлавҳа. `sections` ягона манбаи ҳақиқат аст:
 * `payload.tasks !== undefined` ва `sections.includes("tasks")` ҳамеша ҳамроҳ
 * мераванд, вале хондани `sections` ниятро ошкор нигоҳ медорад.
 */
export interface FieldToday {
  /** «Имрӯз» дар минтақаи вақти ШИРКАТ, на телефон. */
  date: string;
  generated_at: string;
  /** Минтақаи вақти ширкат (IANA) — бе он «имрӯз»-и ду тараф хомӯшона фарқ мекард. */
  timezone: string;
  /** Кодҳои бахшҳое, ки дар ҲАМИН ҷавоб ҳастанд. */
  sections: string[];

  shift?: FieldShiftSection;
  tasks?: FieldTaskSection;
  inspections?: FieldInspectionSection;
  defects?: FieldDefectSection;
  deliveries?: FieldDeliverySection;
  equipment?: FieldEquipmentSection;
  notifications?: FieldNotificationSection;
  approvals?: FieldApprovalSection;
}

export function createFieldApi(http: FieldHttp) {
  return {
    /**
     * Ҷамъбасти рӯзи корбар дар ЯК дархост.
     *
     * Параметр надорад ва надошта бошад: «имрӯз» аз минтақаи вақти ШИРКАТ
     * ҳисоб мешавад ва додани сана аз телефон маҳз ҳамон номувофиқатиро
     * бармегардонд, ки майдони `timezone` барои пӯшидани он ҳаст.
     */
    today(): Promise<FieldToday> {
      return http.get<FieldToday>(TODAY);
    },
  };
}

export type FieldApi = ReturnType<typeof createFieldApi>;
