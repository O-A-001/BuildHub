// Табдили қимати хоми backend ба матни ХОНДАШАВАНДА барои харидор.
//
// *** ЧАРО ЯК ҶОЙ ***
// Ҳар саҳифаи портал ҳамон се саволро дорад: «агар `null` бошад чӣ нависем»,
// «масоҳатро чӣ тавр формат кунем» ва «ҳолати `contract_pending`-ро чӣ тавр
// нависем». Ҳар нусхаи ин мантиқ як имконияти нав буд, ки коди хом ба экран
// барояд. Ин ҷо ЯГОНА қоида: агар тарҷума набошад — «маълумот нест», ҳеҷ гоҳ
// худи код.
//
// Файл `.ts` аст, на `.tsx`: ин ҷо ҳеҷ JSX нест — танҳо сатр ва класс.

import {
  formatDate,
  formatDateTime,
  formatDecimal,
  formatMoney,
  hasTranslation,
  type Locale,
} from "@buildhub/i18n";

/** `t`-и `useLocale()` — ҳамин имзо дар ҳамаи саҳифаҳо. */
export type Translate = (key: string) => string;

/** «маълумот нест» — ЯГОНА ҷои ин матн. */
export function noData(t: Translate): string {
  return t("customerPortal.common.value.none");
}

/** Матн ё «маълумот нест» (сатри холии backend низ «нест» ҳисоб мешавад). */
export function textOrNone(t: Translate, value: string | null | undefined): string {
  return typeof value === "string" && value.trim() !== "" ? value : noData(t);
}

/**
 * Адад ё «маълумот нест».
 *
 * `0` қимати ҲАҚИҚӢ аст ва ҳамчун `0` намоиш дода мешавад — санҷиш маҳз
 * `null`/`undefined`-ро мебинад, на `falsy`-ро.
 */
export function numberOrNone(t: Translate, value: number | null | undefined): string {
  return value === null || value === undefined ? noData(t) : String(value);
}

/**
 * Масоҳат: «62,50 м²».
 *
 * Қимат Decimal-и САТР аст ва ҳеҷ гоҳ ба `number` табдил намеёбад
 * (`formatDecimal` бо BigInt кор мекунад).
 */
export function areaOrNone(
  locale: Locale,
  t: Translate,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return `${formatDecimal(locale, value, 2)} ${t("customerPortal.common.value.squareMeters")}`;
}

/** Ҳиссаи моликият: «50,00 %». */
export function percentOrNone(
  locale: Locale,
  t: Translate,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return `${formatDecimal(locale, value, 2)} %`;
}

/**
 * Ҳолати алоқа ба ҷумлаи фаҳмо (§96).
 *
 * Агар backend ҳолати НАВ илова кунад ва тарҷума ҳанӯз набошад, харидор
 * «маълумот нест» мебинад — на `handover_pending`. Коди хом ҳеҷ гоҳ ба экран
 * намебарояд.
 */
export function statusText(locale: Locale, t: Translate, status: string): string {
  const key = `customerPortal.properties.status.${status}`;
  return hasTranslation(locale, key) ? t(key) : noData(t);
}

/**
 * Навъи ороиш (`finishing_type`) ба матн.
 *
 * *** ЧАРО КАЛИДИ `public.apartments.` ***
 * Ҳамон луғате истифода мешавад, ки сомонаи ОММАВӢ дорад — он аллакай барои
 * ХАРИДОР навишта шудааст («Калид ба даст», на «turnkey»). Нусхаи дуюми
 * ҳамон шаш матн дар namespace-и портал ду ҷои тарҷума месохт.
 */
export function finishingText(locale: Locale, t: Translate, code: string): string {
  const key = `public.apartments.finishing.${code}`;
  return code !== "" && hasTranslation(locale, key) ? t(key) : noData(t);
}

/** Нақши муштарӣ (харидор/ҳамхаридор/…) — ҳамон қоидаи `statusText`. */
export function roleText(locale: Locale, t: Translate, role: string): string {
  const key = `customerPortal.properties.role.${role}`;
  return hasTranslation(locale, key) ? t(key) : noData(t);
}

/**
 * Пул: «12 500,00 TJS».
 *
 * *** `parseFloat` МАМНӮЪ ***
 * Қимат Decimal-и САТР аст (DRF `COERCE_DECIMAL_TO_STRING`). `formatMoney`
 * бо BigInt кор мекунад ва дақиқиро гум намекунад; ҳар `Number(value)` дар
 * маблағи калон яклухткунии дигар медод ва экрани харидор бо ҳисоби ширкат
 * мувофиқ намеомад.
 */
export function moneyOrNone(
  locale: Locale,
  t: Translate,
  value: string | null | undefined,
  currency: string
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return formatMoney(locale, value, currency);
}

/** Сана ё «маълумот нест» (сатри холии backend низ «нест» ҳисоб мешавад). */
export function dateOrNone(
  locale: Locale,
  t: Translate,
  iso: string | null | undefined
): string {
  if (iso === null || iso === undefined || iso === "") return noData(t);
  return formatDate(locale, iso);
}

/** Сана ва вақт ё «маълумот нест». */
export function dateTimeOrNone(
  locale: Locale,
  t: Translate,
  iso: string | null | undefined
): string {
  if (iso === null || iso === undefined || iso === "") return noData(t);
  return formatDateTime(locale, iso);
}

/**
 * ҲАР коди enum-и backend ба ҷумлаи фаҳмо (§96) — ЯГОНА қоида.
 *
 * `prefix` намуди `customerPortal.installments.status.` дорад. Агар backend
 * қимати НАВ илова кунад ва тарҷума ҳанӯз набошад, харидор «маълумот нест»
 * мебинад — на `partially_paid`. Ҳеҷ коди хом ба экран намебарояд, ва тести
 * компонентӣ маҳз ҳаминро месанҷад.
 */
export function enumText(
  locale: Locale,
  t: Translate,
  prefix: string,
  code: string | null | undefined
): string {
  if (code === null || code === undefined || code === "") return noData(t);
  const key = `${prefix}${code}`;
  return hasTranslation(locale, key) ? t(key) : noData(t);
}

/**
 * Ҳаҷми файл барои намоиш: «1,2 MB» ё «860 KB».
 *
 * Воҳид тарҷума намешавад (KB/MB дар ҳар се забон якхела навишта мешавад),
 * вале худи адад аз рӯи забон формат мегирад — ҷудокунандаи касрӣ дар tg/ru
 * вергул аст.
 */
export function fileSizeText(
  locale: Locale,
  t: Translate,
  size: number | null | undefined
): string {
  if (size === null || size === undefined || size <= 0) return noData(t);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  // Ду рақами касрӣ ба сатр — баъд ҳамон роҳи Decimal (бе `toFixed`-и float
  // дар маблағ, ин ҷо танҳо ҳаҷм аст ва дақиқии молиявӣ талаб намешавад).
  const megabytes = (size / (1024 * 1024)).toFixed(1);
  return `${formatDecimal(locale, megabytes, 1)} MB`;
}

/**
 * Классҳои CSS-и нишонаи ҳолат.
 *
 * *** РАНГ ЯГОНА НИШОНА НЕСТ (§95) ***
 * Ранг танҳо ТАКРОРи маънист: дар канори он ҳамеша МАТН меистад
 * (`statusText`) ва нуқтаи шакли пур/холӣ. Корбари ранггумкунанда ҳеҷ
 * маълумотро гум намекунад.
 */
export function statusTone(status: string): string {
  switch (status) {
    case "handed_over":
      return "badge badge--done";
    case "contracted":
    case "active":
      return "badge badge--ok";
    case "cancelled":
      return "badge badge--off";
    default:
      // `reserved`, `contract_pending`, `handover_pending` ва ҳар ҳолати нав.
      return "badge badge--wait";
  }
}

/**
 * Ранги нишонаи ҳолати ШАРТНОМА.
 *
 * Ранг ТАКРОРи маънист — матн ҳамеша дар канори он меистад
 * (`enumText(..., "customerPortal.contracts.status.")`).
 */
export function contractTone(status: string): string {
  switch (status) {
    case "completed":
      return "badge badge--done";
    case "signed":
    case "active":
      return "badge badge--ok";
    case "cancelled":
    case "superseded":
      return "badge badge--off";
    default:
      // `draft`, `prepared`, `sent_to_customer`, `awaiting_signature`.
      return "badge badge--wait";
  }
}

/** Ранги нишонаи сатри ҷадвали қистҳо. */
export function scheduleTone(status: string): string {
  switch (status) {
    case "paid":
      return "badge badge--done";
    case "overdue":
      // ЯГОНА ранги «хатар» дар ҷадвал — вале матн («мӯҳлат гузашт») ҳатмист.
      return "badge badge--alert";
    case "cancelled":
      return "badge badge--off";
    case "partially_paid":
    case "due":
      return "badge badge--ok";
    default:
      return "badge badge--wait";
  }
}

/**
 * Ранги нишонаи ҳолати ДАРХОСТ (9.7).
 *
 * Ранг ТАКРОРи маънист: матн ҳамеша дар канори он меистад
 * (`enumText(..., "customerPortal.requests.status.")`). `waiting_customer`
 * ранги «интизор» мегирад, зеро навбат аз ХАРИДОР аст — вале худи ҷумла
 * («дар интизори ҷавоби шумо») инро мегӯяд, на ранг.
 */
export function requestTone(status: string): string {
  switch (status) {
    case "resolved":
      return "badge badge--done";
    case "open":
    case "in_progress":
      return "badge badge--ok";
    case "closed":
    case "cancelled":
      return "badge badge--off";
    default:
      // `waiting_customer` ва ҳар ҳолати нав.
      return "badge badge--wait";
  }
}

/**
 * Фоизи иҷро: «42,5 %» ё «маълумот нест».
 *
 * Қимат САТРи Decimal-и snapshot-и ЯХКАРДА аст. `parseFloat` ин ҷо низ
 * МАМНӮЪ: рақами экран бояд айнан ҳамон бошад, ки ширкат тасдиқ кардааст.
 */
export function progressPercent(
  locale: Locale,
  t: Translate,
  value: string | null | undefined
): string {
  if (value === null || value === undefined || value === "") return noData(t);
  return `${formatDecimal(locale, value, 1)} %`;
}

/**
 * Моҳи тахминии анҷом: «2027-03» -> «03.2027».
 *
 * Санаи ДАҚИҚ сохта НАМЕШАВАД: backend қасдан танҳо моҳ медиҳад ва илова
 * кардани рӯз (масалан «01») ба ваъдаи шартномавӣ монанд мешуд.
 */
export function forecastMonthText(t: Translate, value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return noData(t);
  const match = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (match === null) return noData(t);
  return `${match[2]}.${match[1]}`;
}

/**
 * Сарлавҳаи огоҳинома аз рӯи КОДи рӯйдод.
 *
 * Backend `title`-ро ба ЯК забон нигоҳ медорад, бинобар ин тартиб чунин
 * аст: тарҷумаи коди `type` → худи `title`-и сервер → «маълумот нест».
 * Коди хом (`portal.request.replied`) ҳеҷ гоҳ ба экран намебарояд.
 */
export function notificationTitle(
  locale: Locale,
  t: Translate,
  type: string,
  title: string
): string {
  const key = `customerPortal.notifications.event.${type}`;
  if (type !== "" && hasTranslation(locale, key)) return t(key);
  return textOrNone(t, title);
}

/**
 * Ранги нишонаи ҳолати СУПОРИДАН (9.8).
 *
 * Ранг ТАКРОРи маънист: матн ҳамеша дар канори он меистад
 * (`enumText(..., "customerPortal.handover.status.")`). `issues_found` ранги
 * «хатар» намегирад — нуқс ёфтан қисми ОДДИИ раванд аст ва харидорро набояд
 * тарсонад; ҷумла худаш мегӯяд, ки чӣ рӯй дод.
 */
export function handoverTone(status: string): string {
  switch (status) {
    case "completed":
      return "badge badge--done";
    case "accepted":
    case "ready":
    case "ready_for_acceptance":
      return "badge badge--ok";
    case "cancelled":
      return "badge badge--off";
    default:
      // `not_ready`, `preparing`, `scheduled`, `inspection_in_progress`,
      // `issues_found`, `awaiting_resolution` ва ҳар ҳолати нав.
      return "badge badge--wait";
  }
}

/**
 * Ранги нишонаи ҳолати ДАЪВОИ КАФОЛАТӢ (9.8).
 *
 * `rejected` ЯГОНА ранги «хатар» аст ва дар канори он ҳамеша `reject_reason`
 * нишон дода мешавад — маҳз сабаб ба саволи харидор ҷавоб медиҳад, на ранг.
 */
export function warrantyTone(status: string): string {
  switch (status) {
    case "resolved":
    case "closed":
      return "badge badge--done";
    case "rejected":
      return "badge badge--alert";
    case "accepted":
    case "in_progress":
      return "badge badge--ok";
    default:
      // `submitted`, `under_review`, `scheduled` ва ҳар ҳолати нав.
      return "badge badge--wait";
  }
}

/** Ранги нишонаи ҳолати ПАРДОХТ ва далели пардохт. */
export function paymentTone(status: string): string {
  switch (status) {
    case "confirmed":
    case "accepted":
      return "badge badge--done";
    case "rejected":
      return "badge badge--alert";
    case "reversed":
      return "badge badge--off";
    default:
      // `pending`, `submitted`, `under_review`.
      return "badge badge--wait";
  }
}
