// Доимиҳои домени банди объект: роҳҳо, иҷозатҳо ва номи амалҳо.
//
// ЧАРО ЯК ФАЙЛ. Роҳ ва коди иҷозат дар се саҳифа (рӯйхат, банди нав, тафсилот)
// ва дар тестҳо истифода мешаванд. Сатри аз даст навишташуда хатои компилятсия
// намедиҳад — он ҳамчун пайванди шикаста ё тугмаи ноаён зоҳир мешавад, ва чунин
// камбудӣ дер ошкор мегардад.
//
// ЯГОН ҚОИДАИ БИЗНЕС ИН ҶО НЕСТ. Ин ҷо на рӯйхати ҳолатҳо ҳаст ва на матритсаи
// гузариш: кадом амал ҳоло имконпазир аст, танҳо `GET .../allowed-actions/`
// мегӯяд. Ин ҷо танҳо НОМИ амал аст, то саҳифа онро аз рӯи ҳамон ном ёфта
// тавонад.

/** Рӯйхати бандҳо. */
export const RESERVATIONS_HREF = "/crm/reservations";

/** Шакли банди нав. */
export const NEW_RESERVATION_HREF = "/crm/reservations/new";

/** Саҳифаи як банд. */
export function reservationHref(id: string): string {
  return `${RESERVATIONS_HREF}/${id}`;
}

/** Саҳифаи объект (Phase 2). */
export function unitHref(id: string): string {
  return `/units/${id}`;
}

/** Саҳифаи тамос. */
export function contactHref(id: string): string {
  return `/crm/contacts/${id}`;
}

/** Саҳифаи lead. */
export function leadHref(id: string): string {
  return `/crm/leads/${id}`;
}

/** Саҳифаи deal. */
export function opportunityHref(id: string): string {
  return `/crm/opportunities/${id}`;
}

// --- иҷозатҳо ----------------------------------------------------------------
// Аз `apps/reservations/views.py` -> `required_permissions`. Диққат: БЕ
// префикси `crm_`, зеро бандҳо app-и ҷудогонаанд.

export const RESERVATION_VIEW = "reservation.view";
export const RESERVATION_CREATE_HOLD = "reservation.create_hold";

// --- номҳои амал (`allowed-actions`) -----------------------------------------
/** Тасдиқи банд. */
export const ACTION_CONFIRM = "confirm";
/** Дарозкунии мӯҳлат. */
export const ACTION_EXTEND = "extend";
/** Бекоркунӣ (сабаб ҳатмист). */
export const ACTION_CANCEL = "cancel";
/** Озодкунӣ (сабаб ҳатмист). */
export const ACTION_RELEASE = "release";
/**
 * Табдил ба ШАРТНОМА (P0-1).
 *
 * Номи амал АЙНАН ҳамон сатрест, ки сервер дар `allowed-actions` медиҳад
 * (`apps/reservations/services.py::allowed_actions`). Иҷозати он
 * `customers.manage_contracts` мебошад, на коди `reservation.*` — амали ВОҚЕӢ
 * сохтани шартнома аст.
 */
export const ACTION_CONVERT_TO_CONTRACT = "convert_to_contract";

// --- параметрҳои URL-и шакли банди нав ---------------------------------------
// Шакл метавонад аз саҳифаи объект, тамос, lead ё deal кушода шавад. Ҳамон
// контекст тавассути query фиристода мешавад, то корбар маълумотро дубора
// интихоб накунад.

export const HOLD_PARAM_UNIT = "unit";
export const HOLD_PARAM_CONTACT = "contact";
export const HOLD_PARAM_LEAD = "lead";
export const HOLD_PARAM_OPPORTUNITY = "opportunity";

/**
 * Истинод ба шакли банди нав бо контексти тайёр.
 *
 * Қиматҳои холӣ ба query намеафтанд — суроға тоза мемонад.
 */
export function newHoldHref(context: {
  unit?: string | null;
  contact?: string | null;
  lead?: string | null;
  opportunity?: string | null;
}): string {
  const params = new URLSearchParams();
  const pairs: ReadonlyArray<readonly [string, string | null | undefined]> = [
    [HOLD_PARAM_UNIT, context.unit],
    [HOLD_PARAM_CONTACT, context.contact],
    [HOLD_PARAM_LEAD, context.lead],
    [HOLD_PARAM_OPPORTUNITY, context.opportunity],
  ];
  for (const [key, value] of pairs) {
    if (value !== null && value !== undefined && value !== "") params.set(key, value);
  }
  const query = params.toString();
  return query === "" ? NEW_RESERVATION_HREF : `${NEW_RESERVATION_HREF}?${query}`;
}
