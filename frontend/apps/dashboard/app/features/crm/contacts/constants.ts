// Қарордоди саҳифаҳои контакт: маршрутҳо, иҷозатҳо ва филтрҳо.
//
// Ҳеҷ матн ва ҳеҷ enum ин ҷо нест — танҳо роҳҳо, кодҳои иҷозати backend ва
// табдили филтрҳои URL ба параметрҳои API.

import type { ContactFilters } from "@buildhub/types";
import type { QueryStateValue } from "../../../components/unit/useQueryState";

/**
 * Кодҳои иҷозат аз `CRMContactViewSet.required_permissions`.
 *
 * Ҳеҷ кадоме ин ҷо ихтироъ нашудааст; ҳар яке дар backend санҷида мешавад ва
 * UI онҳоро танҳо барои пинҳон кардани тугмаи бефоида истифода мебарад.
 */
export const CONTACT_PERMISSIONS = {
  view: "crm_contact.view",
  create: "crm_contact.create",
  update: "crm_contact.update",
  archive: "crm_contact.archive",
  restore: "crm_contact.restore",
  merge: "crm_contact.merge",
  viewSensitive: "crm_contact.view_sensitive",
} as const;

/** Маршрутҳои бахши контактҳо — дар як ҷо, то роҳи хом дар саҳифаҳо набошад. */
export const contactRoutes = {
  list: "/crm/contacts",
  create: "/crm/contacts/new",
  detail: (id: string) => `/crm/contacts/${id}`,
  edit: (id: string) => `/crm/contacts/${id}/edit`,
  timeline: (id: string) => `/crm/contacts/${id}/timeline`,
  files: (id: string) => `/crm/contacts/${id}/files`,
} as const;

/**
 * Филтрҳои саҳифаи рӯйхат — ҲАМААШ САТР.
 *
 * Сабаб: ин объект мустақиман ба query string менишинад ва аз он бармегардад.
 * `boolean`-и `useQueryState` `"1"`/`"0"` месозад, вале филтрҳои мо се ҳолат
 * доранд («ҳа», «не», «фарқ надорад»), бинобар ин сатри холӣ = «фарқ надорад».
 *
 * `type`, на `interface`: `useCrmList` талаб мекунад, ки тип ба
 * `Record<string, QueryStateValue>` мувофиқ бошад, ва `interface` index
 * signature-и ноошкоро намегирад.
 */
export type ContactFilterValues = {
  search: string;
  contact_type: string;
  assigned_to: string;
  city: string;
  preferred_language: string;
  is_vip: string;
  is_blacklisted: string;
  is_active: string;
  created_after: string;
  created_before: string;
  include_archived: string;
  ordering: string;
};

/**
 * Қиматҳои пешфарз.
 *
 * Дар сатҳи модул эълон мешавад (на дар бадани компонент): `useCrmList` онро
 * барои тоза кардани URL бо `JSON.stringify` муқоиса мекунад.
 */
export const CONTACT_FILTER_DEFAULTS: ContactFilterValues = {
  search: "",
  contact_type: "",
  assigned_to: "",
  city: "",
  preferred_language: "",
  is_vip: "",
  is_blacklisted: "",
  is_active: "",
  created_after: "",
  created_before: "",
  include_archived: "",
  ordering: "",
};

/** Сатри се-ҳолата -> boolean; ҳар чизи дигар = филтр гузошта нашуд. */
export function triState(raw: string): boolean | undefined {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return undefined;
}

/**
 * `YYYY-MM-DD`-и `<input type="date">` -> ISO-и ПУРРА.
 *
 * ЧАРО ҲАТМИСТ: филтри `IsoDateTimeFilter`-и backend танҳо формати ISO-8601-и
 * ПУРРАРО қабул мекунад (`django_filters.fields.IsoDateTimeField.input_formats`
 * ҳамагӣ як формат дорад). Санаи бе вақт `parse_datetime`-ро `None` мекунад ва
 * тамоми дархост 400 мегирад. Барои ҳудуди БОЛОӢ вақти охири рӯз гузошта
 * мешавад, вагарна «то 5-ум» худи рӯзи 5-умро истисно мекард.
 */
export function isoDayStart(date: string): string | undefined {
  const trimmed = date.trim();
  return trimmed === "" ? undefined : `${trimmed}T00:00:00`;
}

/** Ҳамон, вале охири рӯз — ҳудуди болоии ФАРОГИР. */
export function isoDayEnd(date: string): string | undefined {
  const trimmed = date.trim();
  return trimmed === "" ? undefined : `${trimmed}T23:59:59`;
}

/** Матни буридашуда ё `undefined` — параметри холӣ ба API намеравад. */
export function textParam(raw: string): string | undefined {
  const trimmed = raw.trim();
  return trimmed === "" ? undefined : trimmed;
}

/**
 * Филтрҳои URL -> параметрҳои `GET /crm/contacts/`.
 *
 * Ҳар калид маҳз ҳамонест, ки `ContactFilter`-и backend қабул мекунад — калиди
 * бегона ҳанӯз дар вақти компилятсия хато медиҳад.
 */
export function toContactFilters(
  values: ContactFilterValues & { page: number; page_size: number }
): ContactFilters {
  const filters: ContactFilters = { page: values.page, page_size: values.page_size };

  const search = textParam(values.search);
  if (search !== undefined) filters.search = search;
  const ordering = textParam(values.ordering);
  if (ordering !== undefined) filters.ordering = ordering;

  const contactType = textParam(values.contact_type);
  if (contactType !== undefined) filters.contact_type = contactType;
  const assignedTo = textParam(values.assigned_to);
  if (assignedTo !== undefined) filters.assigned_to = assignedTo;
  const city = textParam(values.city);
  if (city !== undefined) filters.city = city;
  const language = textParam(values.preferred_language);
  if (language !== undefined) filters.preferred_language = language;

  const vip = triState(values.is_vip);
  if (vip !== undefined) filters.is_vip = vip;
  const blacklisted = triState(values.is_blacklisted);
  if (blacklisted !== undefined) filters.is_blacklisted = blacklisted;
  const active = triState(values.is_active);
  if (active !== undefined) filters.is_active = active;

  const after = isoDayStart(values.created_after);
  if (after !== undefined) filters.created_after = after;
  const before = isoDayEnd(values.created_before);
  if (before !== undefined) filters.created_before = before;

  if (values.include_archived === "true") filters.include_archived = true;

  return filters;
}

/** Танҳо барои санҷиши тип: филтрҳо воқеан `QueryStateValue` мебошанд. */
export type ContactFilterValue = QueryStateValue;
