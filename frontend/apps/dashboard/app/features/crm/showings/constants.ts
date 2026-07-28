// Ҳолати рӯйхати НАМОИШҲО ва матни огоҳиҳо.
//
// Функсияҳои СОФ — бе React, то бе render санҷида шаванд.

import { DEFAULT_LOCALE, hasTranslation, type Locale } from "@buildhub/i18n";
import type { CrmShowingFilters, CrmShowingWarning } from "@buildhub/types";
import { dayEndIso, dayStartIso } from "../calendar/model";

/**
 * Кодҳои иҷозат аз `PropertyShowingViewSet.required_permissions`.
 *
 * Ҳеҷ кадоме ин ҷо ихтироъ нашудааст (`apps/permissions/constants.py`). Онҳо
 * дар як ҷо ҷамъ шудаанд, то саҳифа ва доменҳои ҳамсоя (масалан экрани
 * интихоби объект) сатри якхеларо аз даст нанависанд.
 */
export const SHOWING_PERMISSIONS = {
  view: "crm_showing.view",
  create: "crm_showing.create",
  update: "crm_showing.update",
  cancel: "crm_showing.cancel",
} as const;

/** Рӯйхати намоишҳо. */
export const SHOWINGS_HREF = "/crm/showings";

/** Саҳифаи як намоиш. */
export function showingHref(id: string): string {
  return `${SHOWINGS_HREF}/${id}`;
}

// --- параметрҳои URL ---------------------------------------------------------
// Намоиши нав саҳифаи ҶУДОГОНА надорад: он диалоги саҳифаи рӯйхат аст. Барои
// ҳамин контекст тавассути query мерасад — ҳамон коса, ки `newHoldHref` барои
// бандҳо истифода мебарад. Номҳо айнан ҳамон филтрҳои рӯйхатанд
// (`SHOWING_FILTER_DEFAULTS`), яъне як истинод ҲАМ рӯйхатро филтр мекунад ва
// ҲАМ диалогро пур мекунад.

export const SHOWING_PARAM_UNIT = "unit";
export const SHOWING_PARAM_CONTACT = "contact";
export const SHOWING_PARAM_LEAD = "lead";
export const SHOWING_PARAM_OPPORTUNITY = "opportunity";

/** Аломати «диалоги сохтанро фавран кушо». */
export const SHOWING_PARAM_CREATE = "create";
/** Ягона қимати маънодори `create` — ҳар чизи дигар нодида гирифта мешавад. */
export const SHOWING_CREATE_FLAG = "1";

/**
 * Истинод ба саҳифаи рӯйхат бо диалоги сохтани намоиши ТАЙЁР.
 *
 * Қиматҳои холӣ ба query намеафтанд — суроға тоза мемонад.
 */
export function newShowingHref(context: {
  unit?: string | null;
  contact?: string | null;
  lead?: string | null;
  opportunity?: string | null;
}): string {
  const params = new URLSearchParams();
  const pairs: ReadonlyArray<readonly [string, string | null | undefined]> = [
    [SHOWING_PARAM_UNIT, context.unit],
    [SHOWING_PARAM_CONTACT, context.contact],
    [SHOWING_PARAM_LEAD, context.lead],
    [SHOWING_PARAM_OPPORTUNITY, context.opportunity],
  ];
  for (const [key, value] of pairs) {
    if (value !== null && value !== undefined && value !== "") params.set(key, value);
  }
  params.set(SHOWING_PARAM_CREATE, SHOWING_CREATE_FLAG);
  return `${SHOWINGS_HREF}?${params.toString()}`;
}

/**
 * Пешфарзҳои филтр — ҳамаашон дар URL зиндагӣ мекунанд.
 *
 * Ҳама сатранд: `useQueryState` танҳо қиматҳои ҳамворро рамзгузорӣ мекунад ва
 * сатри холӣ маънои «филтр гузошта нашуд»-ро дорад — фарқе, ки boolean дода
 * наметавонист.
 */
export const SHOWING_FILTER_DEFAULTS = {
  search: "",
  ordering: "",
  status: "",
  assigned_agent: "",
  project: "",
  unit: "",
  contact: "",
  lead: "",
  opportunity: "",
  upcoming: "",
  date_from: "",
  date_to: "",
};

export type ShowingFilterValues = typeof SHOWING_FILTER_DEFAULTS;

function text(value: string): string | undefined {
  return value === "" ? undefined : value;
}

/**
 * Филтрҳои URL -> параметрҳои `GET /crm/showings/`.
 *
 * `date_from`/`date_to` рӯзанд, вале сервер ЛАҲЗА интизор аст: марз дар
 * минтақаи ШИРКАТ ҳисоб мешавад, вагарна намоиши соати 23:30 дар як минтақа ба
 * рӯзи дигар меафтод.
 */
export function buildShowingParams(
  values: ShowingFilterValues,
  page: number,
  pageSize: number,
  timeZone: string
): CrmShowingFilters {
  const params: CrmShowingFilters = {
    page,
    page_size: pageSize,
    search: text(values.search),
    ordering: text(values.ordering),
    status: text(values.status),
    assigned_agent: text(values.assigned_agent),
    project: text(values.project),
    unit: text(values.unit),
    contact: text(values.contact),
    lead: text(values.lead),
    opportunity: text(values.opportunity),
    scheduled_after: dayStartIso(values.date_from, timeZone) ?? undefined,
    scheduled_before: dayEndIso(values.date_to, timeZone) ?? undefined,
  };
  if (values.upcoming === "true") params.upcoming = true;
  return params;
}

/**
 * `ordering_fields`-и ВОҚЕИИ `PropertyShowingViewSet`.
 *
 * Ҳеҷ майдони дигар тартиб намешавад: сервер `ordering`-и ношиносро хомӯшона
 * нодида мегирад ва корбар фикр мекунад, ки тугма кор намекунад.
 */
export const SHOWING_SORT_FIELDS = {
  scheduledStart: "scheduled_start",
  scheduledEnd: "scheduled_end",
  createdAt: "created_at",
  status: "status",
} as const;

/**
 * Матни огоҳии `warnings[]`.
 *
 * Backend матни ТАЙЁР мефиристад, вале он ҳамеша ТОҶИКӢ аст — барои корбари
 * ru/en он тарҷума намешавад. Бинобар ин тартиби ҷустуҷӯ чунин аст:
 *   1. `crm.showings.warning.<code>` дар забони корбар;
 *   2. матни сервер (агар код номаълум бошад — масалан огоҳии НАВи backend);
 *   3. матни умумии «огоҳии номаълум».
 *
 * Мавҷудияти калид дар `DEFAULT_LOCALE` низ санҷида мешавад: тести parity
 * кафолат медиҳад, ки ҳар се забон ҳамон маҷмӯи калидҳоро доранд.
 */
export function showingWarningKey(warning: CrmShowingWarning, locale: Locale): string | null {
  const key = `crm.showings.warning.${warning.code}`;
  if (hasTranslation(locale, key) || hasTranslation(DEFAULT_LOCALE, key)) return key;
  return null;
}

/** Матни ниҳоии огоҳӣ. `translate` — `t()`-и саҳифа. */
export function showingWarningText(
  warning: CrmShowingWarning,
  locale: Locale,
  translate: (key: string) => string
): string {
  const key = showingWarningKey(warning, locale);
  if (key !== null) return translate(key);
  const raw = warning.message.trim();
  return raw === "" ? translate("crm.showings.warning.unknown") : raw;
}
