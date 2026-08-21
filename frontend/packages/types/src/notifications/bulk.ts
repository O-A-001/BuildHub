// Типҳои ЭЪЛОНИ ОММАВӢ ба харидорон (Phase 16).
//
// САРЧАШМАИ ҲАР МАЙДОН:
//   * `backend/apps/notifications/serializers.py` — чор serializer-и бахши
//     «Фиристодани ОММАВӢ»;
//   * `backend/apps/notifications/services_bulk.py` — `Outcome`, `BULK_TYPE_PREFIX`;
//   * `backend/apps/notifications/views_bulk.py` — `_SCOPE_MODELS`;
//   * `backend/apps/notifications/templates.py` — `MessageTemplate`.
//
// Ҳар рӯйхат ДАСТӢ навишта шудааст ва
// `packages/api-client/src/notifications/__tests__/contract.test.ts` онро бо
// худи файли Python муқоиса мекунад — ҳамон қоидаи Phase 4.5.
//
// *** ЧАРО ИН ҶО ҲЕҶ РӮЙХАТИ `roles`/`link_statuses` НЕСТ ***
// Қиматҳои иҷозатдодашудаи ин ду филтр дар `apps/portal/models_property`
// (`PropertyRole`, `ACTIVE_PROPERTY_STATUSES`) зиндагӣ мекунанд ва
// `services_bulk._validated_choice_list` онҳоро дар `details.allowed`-и хатои
// 400 ОШКОРО бармегардонад. Такрори онҳо дар frontend як манбаи дуюми ҳақиқат
// месохт: рӯзи илова шудани нақши нав мизоҷ хомӯшона кӯҳна мешуд ва корбар
// «қимати номаълум»-и худи худро мегирифт. Аз ин рӯ мизоҷ рӯйхатро аз СЕРВЕР
// мегирад (ниг. `api-client/src/notifications/bulk.ts::discoverChoices`) ва то
// гирифтани он ҳеҷ матритса намесозад.

import type { ISODateTime, UUID } from "../index";

// =============================================================================
// 1. Қолаб ва навъи огоҳинома
// =============================================================================

/**
 * Коди қолаби ЭЪЛОН — ягона қолаби категорияи `marketing` дар реестр.
 *
 * САРЧАШМА: `templates.py::MessageTemplate.PORTAL_ANNOUNCEMENT`.
 *
 * *** ЧАРО МИЗОҶ КОДРО МЕДОНАД, ВАЛЕ КАТЕГОРИЯРО НЕ ***
 * `plan_announcement` қолаби ғайримаркетингиро РАД мекунад ва дар `details`
 * рӯйхати `marketing_templates`-ро бармегардонад. Яъне ҳатто агар ин собит
 * кӯҳна шавад, корбар ҷумлаи возеҳ ва рӯйхати дурустро аз СЕРВЕР мебинад, на
 * саҳифаи шикаста.
 */
export const MESSAGE_ANNOUNCEMENT_TEMPLATE_CODE = "portal.announcement";

/**
 * Префикси `Notification.type`-и ҳар сатри партиявӣ.
 *
 * САРЧАШМА: `services_bulk.BULK_TYPE_PREFIX`. Ҷавоби `/plan/` майдони
 * `notification_type`-ро маҳз бо ҳамин префикс месозад
 * (`message.portal.announcement`) ва саҳифа онро ҳамчун матни МОШИНӢ нишон
 * медиҳад — корбар бояд бидонад, ки сатри огоҳинома чӣ ном мегирад.
 */
export const MESSAGE_BULK_TYPE_PREFIX = "message.";

// =============================================================================
// 2. Доира
// =============================================================================
//
// САРЧАШМА: `views_bulk.py::_SCOPE_MODELS` (калидҳо).

export const MESSAGE_BULK_SCOPE_FIELDS = [
  "project",
  "building",
  "unit",
] as const;

export type MessageBulkScopeField = (typeof MESSAGE_BULK_SCOPE_FIELDS)[number];

/**
 * Доираи эълон — ҳадди ақал ЯКЕ ҳатмист.
 *
 * `MessageBulkPlanRequestSerializer.validate` дархости бе ҳеҷ доираро рад
 * мекунад (`400 validation_error`, `details[0].field === "project"`), ва
 * `customer_recipients` ҳамон санҷишро барои даъваткунандаи ғайри-HTTP такрор
 * мекунад (`details.required_one_of`). Ду шакли гуногуни ҳамон як қоида —
 * мизоҷ бояд ҳардуро фаҳмад.
 */
export type MessageBulkScope = Partial<Record<MessageBulkScopeField, UUID>>;

// =============================================================================
// 3. Дархости пешнамоиш
// =============================================================================

export interface MessageBulkPlanRequest {
  /** Коди қолаб; бояд категорияи `marketing` дошта бошад. */
  template_code: string;
  project?: UUID | null;
  building?: UUID | null;
  unit?: UUID | null;
  /**
   * Нақшҳои алоқаи муштарӣ↔объект.
   *
   * НАФИРИСТОДАН (`undefined`) ва рӯйхати ХОЛӢ ду чизи ТАМОМАН гуногунанд:
   * набудани майдон маънои пешфарзи backend-ро дорад (`buyer` + `co_buyer`),
   * рӯйхати холӣ бошад `400` бо рӯйхати `allowed` медиҳад. Маҳз ҳамин фарқ
   * механизми кашфи қиматҳоро имконпазир мекунад.
   */
  roles?: readonly string[];
  /** Ҳолати алоқа; ҳамон қоидаи `roles`. */
  link_statuses?: readonly string[];
}

// =============================================================================
// 4. Ҷавоби пешнамоиш
// =============================================================================

/**
 * Натиҷаи қарор барои ЯК гиранда.
 *
 * САРЧАШМА: `services_bulk.py::Outcome`.
 *
 * `deferred` РАД НЕСТ: сатри огоҳинома фавран сохта мешавад ва танҳо канали
 * берунӣ то охири соатҳои хомӯшӣ интизор мешавад — маҳз барои ҳамин
 * `will_send = allowed + deferred`.
 */
export const MESSAGE_BULK_OUTCOMES = [
  "allowed",
  "blocked_consent",
  "blocked_preference",
  "deferred",
] as const;

export type MessageBulkOutcome = (typeof MESSAGE_BULK_OUTCOMES)[number];

/** Оё ин коди натиҷаи шинохта аст? Коди нави backend саҳифаро НАМЕШИКАНАД. */
export function isMessageBulkOutcome(code: string): code is MessageBulkOutcome {
  return (MESSAGE_BULK_OUTCOMES as readonly string[]).includes(code);
}

/**
 * Як сатри намунаи пешнамоиш — БЕ ҳеҷ PII.
 *
 * САРЧАШМА: `MessageBulkDecisionSerializer`. `recipient_id` идентификатор аст,
 * на суроға: пешнамоиш ба саволи «чанд нафар ва чаро» ҷавоб медиҳад, на ба
 * «рӯйхатро ба ман деҳ».
 */
export interface MessageBulkDecision {
  recipient_id: string;
  outcome: string;
  reason: string;
}

/**
 * Ҷавоби `POST /messages/bulk/plan/`.
 *
 * САРЧАШМА: `MessageBulkPlanSerializer`. Майдони `targets` (PII) дар ин ҷавоб
 * ҚАСДАН НЕСТ — `views_bulk._plan_payload` онро мебарорад.
 */
export interface MessageBulkPlan {
  plan_id: string;
  template_code: string;
  /** `message.` + `template_code` — ниг. `MESSAGE_BULK_TYPE_PREFIX`. */
  notification_type: string;
  /** Ҳамаи гирандагони доира. */
  total: number;
  /** Фавран мераванд. */
  allowed: number;
  /** Розигии маркетингӣ нест ё обуна бекор шудааст. */
  blocked_by_consent: number;
  /** Худи гиранда каналро хомӯш кардааст. */
  blocked_by_preference: number;
  /** Соати хомӯшӣ — мераванд, вале ДЕРТАР. */
  deferred: number;
  /** `allowed + deferred` — чанд сатр воқеан сохта мешавад. */
  will_send: number;
  /** Мӯҳлати зиндагии план (сония); пас аз он `execute` `404` медиҳад. */
  expires_in: number;
  sample: MessageBulkDecision[];
}

/**
 * Чанд гиранда РАД шуд — `total - will_send`.
 *
 * ФУНКСИЯИ СОФ ва ҳамеша аз рақамҳои СЕРВЕР ҳисоб мешавад: ҷамъи дастии
 * `blocked_by_consent + blocked_by_preference` рӯзи илова шудани сабаби СЕЮМ
 * хомӯшона нодуруст мешуд ва саҳифа камтар аз ҳақиқат нишон медод.
 */
export function messageBulkBlockedCount(plan: MessageBulkPlan): number {
  return Math.max(0, plan.total - plan.will_send);
}

// =============================================================================
// 5. Иҷро
// =============================================================================

/**
 * Бадани `POST /messages/bulk/execute/` — ТАНҲО `plan_id`.
 *
 * САРЧАШМА: `MessageBulkExecuteRequestSerializer`. Ҳеҷ рӯйхати гиранда ва ҳеҷ
 * коди қолаб қабул намешавад — фиристодан бе пешнамоиш имконнопазир аст.
 */
export interface MessageBulkExecuteRequest {
  plan_id: string;
}

/**
 * Ҷавоби `POST /messages/bulk/execute/` — рақами ВОҚЕӢ, на пешгӯии план.
 *
 * САРЧАШМА: `MessageBulkResultSerializer`.
 */
export interface MessageBulkResult {
  plan_id: string;
  /** Чанд сатри огоҳинома воқеан сохта шуд. */
  created: number;
  blocked_by_consent: number;
  blocked_by_preference: number;
  /** Гиранда дигар узви ФАЪОЛИ ширкат нест. */
  not_eligible: number;
  /** Ҳамон гиранда дар ҳамон план аллакай сатр дошт. */
  duplicates: number;
  /**
   * `true` = ин ҳамон ҷавоби партияи ПЕШТАР иҷрошуда аст.
   *
   * UI бояд «аллакай фиристода шуд» гӯяд, на «боз 1 240 нафар гирифтанд» —
   * вагарна корбар рақамро ду бор мешуморад.
   */
  already_executed: boolean;
}

/** Чанд гиранда ҳангоми ИҶРО рад шуд — ҳамаи чор сабаби ҷавоб. */
export function messageBulkResultBlocked(result: MessageBulkResult): number {
  return (
    result.blocked_by_consent +
    result.blocked_by_preference +
    result.not_eligible +
    result.duplicates
  );
}

// =============================================================================
// 6. Кашфи қиматҳои иҷозатдодашуда
// =============================================================================

/**
 * Он чизе, ки СЕРВЕР дар бораи филтрҳо гуфтааст.
 *
 * Массиви ХОЛӢ маънои «мо ҳанӯз намедонем»-ро дорад, на «ҳеҷ қимат нест»: дар
 * он ҳолат UI матритса намесозад ва пешфарзи backend бетағйир мемонад. Ин
 * фарқ ҳаётист — рӯйхати холии ба `roles` фиристодашуда `400` мегирад.
 */
export interface MessageBulkChoices {
  roles: string[];
  link_statuses: string[];
}

/** Оё сервер ҳадди ақал як филтрро ошкор кардааст? */
export function hasMessageBulkChoices(choices: MessageBulkChoices): boolean {
  return choices.roles.length > 0 || choices.link_statuses.length > 0;
}

// =============================================================================
// 7. Ёварони соф барои саҳифа
// =============================================================================

/** Оё дар доира ҳадди ақал як майдон пур аст? */
export function hasMessageBulkScope(scope: MessageBulkScope): boolean {
  return MESSAGE_BULK_SCOPE_FIELDS.some((field) => {
    const value = scope[field];
    return typeof value === "string" && value.trim() !== "";
  });
}

/**
 * Доираро ба шакли ҳамвори дархост табдил медиҳад — майдони ХОЛӢ БЕРУН мемонад.
 *
 * `project: ""` ба `UUIDField` мерасид ва `400`-и «идентификатори нодуруст»
 * медод — хатои тамоман дигар аз «доираро нишон надодед», ва корбар онро
 * фаҳмида наметавонист.
 */
export function messageBulkScopePayload(
  scope: MessageBulkScope,
): MessageBulkScope {
  const payload: MessageBulkScope = {};
  for (const field of MESSAGE_BULK_SCOPE_FIELDS) {
    const value = scope[field];
    if (typeof value === "string" && value.trim() !== "")
      payload[field] = value.trim();
  }
  return payload;
}

/**
 * Лаҳзаи гузаштани мӯҳлати план — барои матни «то фалон вақт тасдиқ кунед».
 *
 * `expires_in` сония аст ва аз лаҳзаи ҶАВОБ ҳисоб мешавад. Мизоҷ вақти
 * абсолютиро ХУДАШ месозад: соати сервер ва соати браузер ҳамеша як нестанд ва
 * фарқи онҳо дар ин ҷо танҳо ба матн таъсир мекунад, на ба қарор — қарори
 * ниҳоӣ ҳамоно дар сервер аст (`load_plan` -> `404`).
 */
export function messageBulkPlanExpiry(
  plan: MessageBulkPlan,
  now: number,
): ISODateTime {
  const seconds = Number.isFinite(plan.expires_in)
    ? Math.max(0, plan.expires_in)
    : 0;
  return new Date(now + seconds * 1000).toISOString();
}
