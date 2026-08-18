// Типҳои ДАРХОСТИ НЕСТКУНИИ ҲИСОБ (`/api/v1/compliance/deletion-requests/`).
//
// Сарчашма: `apps/compliance/serializers.py :: AccountDeletionRequestSerializer`.
//
// *** `reason` ДАР ҶАВОБ НЕСТ ***
// Он матни ОЗОДи корбар аст ва метавонад маълумоти шахсии шахси сеюмро дошта
// бошад, ҳол он ки рӯйхати дархостҳоро маъмури ширкат мебинад. Мизоҷ онро
// МЕФИРИСТАД, вале ҲЕҶ ГОҶ пас намегирад — аз ин рӯ дар `AccountDeletionRequest`
// чунин майдон нест ва саҳифа набояд онро дар ҷадвал ваъда диҳад.

import type { ISODateTime, UUID } from "../index";
import type { DeletionEffect, DeletionRequestStatus, DeletionScope } from "./common";

/**
 * Матни ОШКОРи «чӣ мешавад ва чӣ мемонад».
 *
 * `GET /compliance/deletion-requests/disclosure/`. Он аз ҲАМОН реестре меояд,
 * ки амалро иҷро мекунад (`registry_anonymize`), яъне ваъда ва рафтор аз як
 * манбаъанд.
 *
 * *** ЧАРО МАТН АЗ СЕРВЕР МЕОЯД, НА АЗ ЛУҒАТИ МИЗОҶ ***
 * Агар UI матни ХУДРО менавишт, рӯзи тағйири реестр ду ҳақиқат пайдо мешуд:
 * он чи backend мекунад ва он чи экран ваъда медиҳад. Аз ин рӯ ин ягона ҷоест,
 * ки матни тарҷуманашуда бевосита намоиш дода мешавад — сарлавҳаҳо аз луғат,
 * ХУДИ мазмун аз сервер.
 */
export interface DeletionDisclosure {
  effect: DeletionEffect;
  /**
   * Давраи интизорӣ бо рӯз, ё `null` вақте ки иҷрокунанда ХОМӮШ аст.
   *
   * `null` қасдан аст, на камбудӣ: то фаъол шудани байрақ ҳеҷ давраи интизории
   * ВОҚЕӢ вуҷуд надорад ва рақами мушаххас ваъдаи бе пушт мебуд. UI бояд дар
   * ин ҳолат ҳеҷ сана нишон надиҳад.
   */
  grace_days: number | null;
  /**
   * Оё иҷрокунандаи ХУДКОР воқеан кор мекунад
   * (`COMPLIANCE_DELETION_ENABLED`)?
   *
   * *** ЧАРО ИН МАЙДОН ҲАЁТӢ АСТ ***
   * Вақте ки он `false` аст, `POST /deletion-requests/` **503**
   * `compliance_deletion_unavailable` медиҳад — яъне тугмаи фаъоли «Дархости
   * несткунӣ» кафолатан ба хато мебарад. Пеш аз ин майдон сарҳад `201` бо
   * санаи 30-рӯза бармегардонд ва дархост АБАДӢ дар `pending` мемонд: ҳеҷ
   * email, ҳеҷ `error_note`, ҳеҷ сигнал. UI бояд маҳз ҳамин парчамро бихонад,
   * на санаро.
   */
  execution_enabled: boolean;
  summary: string;
  /** `registry_anonymize.RETAINED_NOTES` — `калид -> ҷумлаи тавзеҳӣ`. */
  retained: Record<string, string>;
}

/** Як дархости несткунӣ. */
export interface AccountDeletionRequest {
  id: UUID;
  scope: DeletionScope;
  /** Соҳиби ҳисоб барои `scope=user`; барои `scope=company` — `null`. */
  subject_user: UUID | null;
  status: DeletionRequestStatus;
  /** Он чи ВОҚЕАН рӯй медиҳад — ҳамеша `anonymize`, ҳеҷ гоҳ «ҳазфи пурра». */
  effect: DeletionEffect;
  /** Санаи НАҚШАВӢ — ниг. `deletionExecutionIsProven`. */
  execute_after: ISODateTime;
  requested_by: UUID | null;
  cancelled_at: ISODateTime | null;
  cancelled_by: UUID | null;
  completed_at: ISODateTime | null;
  /** `{"<registry key>": <шумораи сатрҳои анонимшуда>}` — далели иҷро. */
  result: Record<string, number>;
  error_note: string;
  created_at: ISODateTime;
  updated_at: ISODateTime;
  row_version: number;
}

/**
 * Ҷавоби `POST` — сатр + ошкорнома дар ЯК бадан.
 *
 * `views.py` ошкорномаро ҲАМРОҲИ ҷавоб мегузорад, то UI ҳатто дар экрани
 * «қабул шуд» ҳамон матни ростро такрор кунад, на «нест шуд».
 */
export interface AccountDeletionRequestCreated extends AccountDeletionRequest {
  disclosure: DeletionDisclosure;
}

/**
 * Бадани `POST /compliance/deletion-requests/`.
 *
 * `acknowledge_effect` ҳатман `true` — ин на расмият, балки талаботи «ҳеҷ
 * ваъдаи дурӯғ» дар шакли СОХТОРӢ мебошад (serializer бе он 400 медиҳад).
 * Мизоҷ набояд онро БЕВОСИТА `true` монад: он бояд аз амали ВОҚЕИИ корбар
 * ояд, вагарна тасдиқ маънои худро гум мекунад.
 */
export interface AccountDeletionCreateBody {
  scope: DeletionScope;
  subject_user_id?: UUID | null;
  reason?: string;
  acknowledge_effect: boolean;
}

/** Филтрҳои рӯйхат. */
export interface DeletionRequestListFilters {
  scope?: DeletionScope;
  status?: DeletionRequestStatus;
  page?: number;
  page_size?: number;
  ordering?: string;
}

// =============================================================================
// ҲАҚИҚАТИ ИҶРО — ЯГОНА ҶОИ ҚАРОР
// =============================================================================

/**
 * Оё несткунӣ ВОҚЕАН иҷро шудааст?
 *
 * *** ЧАРО ИН ФУНКСИЯ ВУҶУД ДОРАД ***
 * `execute_after` танҳо як САНАИ НАҚШАВӢ аст — далели иҷро НЕСТ. Иҷрокунанда
 * task-и даврии `apps/compliance/tasks.py` мебошад ва он пушти калиди
 * `COMPLIANCE_DELETION_ENABLED` меистад, ки дар танзимоти базавӣ ПЕШФАРЗ
 * ХОМӮШ аст (`base.py`). Яъне сатри `pending` бо санаи ГУЗАШТА комилан
 * мумкин аст ва ҳеҷ байт даст нахӯрдааст.
 *
 * Аз ин рӯ UI ҲЕҶ ГОҲ набояд аз рӯи сана бигӯяд «маълумоти шумо нест карда
 * мешавад». Ягона далели иҷро ҳамин аст: сервер ХУДАШ ҳолатро `completed`
 * гузоштааст ва `completed_at` гузоштааст. То он лаҳза матни рост ин аст:
 * «дархост қабул шуд; ҳанӯз ҳеҷ чиз тағйир наёфтааст».
 */
export function deletionExecutionIsProven(row: AccountDeletionRequest): boolean {
  return row.status === "completed" && row.completed_at !== null;
}

/**
 * Оё сатр ҳанӯз ҳеҷ маълумотро тағйир НАДОДААСТ?
 *
 * `pending` ва `cancelled` — ҳеҷ чиз даст нахӯрдааст. `processing` бошад
 * аллакай дар нимаи роҳ аст ва «ҳеҷ чиз нашуд» дар он ҳолат дурӯғ мебуд.
 */
export function deletionLeftDataUntouched(row: AccountDeletionRequest): boolean {
  return row.status === "pending" || row.status === "cancelled";
}

/**
 * Чанд сатр воқеан анонимизатсия шуд — аз ҳисоботи СЕРВЕР.
 *
 * `0` бо ҳолати `completed` маънои воқеӣ дорад (чизе барои тозакунӣ набуд) ва
 * бо ҳолати `pending` — ҳеҷ маъно надорад; аз ин рӯ саҳифа ин рақамро танҳо
 * дар якҷоягӣ бо `deletionExecutionIsProven` нишон медиҳад.
 */
export function deletionAffectedRows(row: AccountDeletionRequest): number {
  return Object.values(row.result).reduce(
    (sum, value) => sum + (Number.isFinite(value) ? value : 0),
    0
  );
}

/** Бандҳои «чӣ нигоҳ дошта мешавад» ҳамчун ҷуфтҳои муайянтартиб. */
export function retainedEntries(
  disclosure: DeletionDisclosure
): Array<readonly [key: string, note: string]> {
  return Object.entries(disclosure.retained).map(([key, note]) => [key, note] as const);
}
