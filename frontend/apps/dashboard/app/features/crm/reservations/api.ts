"use client";

// Пайвасти домени банд ба қабати муштарак.
//
// ЯГОНА кори ин модул — loader-и `allowed-actions`-ро ба реестри умумӣ бастан.
// Реестр (`registerAllowedActionsLoader`) маҳз барои ҳамин ҳаст: қабати
// муштарак роҳҳои домениро намедонад ва набояд донад, вале `CrmAllowedActions`
// бояд барои ҳар навъи объект кор кунад.
//
// Бастан дар САТҲИ МОДУЛ иҷро мешавад: ҳар саҳифае, ки ин модулро ворид
// мекунад, реестри тайёр мегирад — ҳеҷ тартиби махсуси даъват лозим нест.
// Даъвати такрорӣ бехатар аст (`Map.set` қимати пешинаро иваз мекунад), пас
// hot-reload чизеро вайрон намекунад.

import type { ApiClient } from "@buildhub/api-client";
import type { Paginated, ReservationFilters, ReservationListItem, UUID } from "@buildhub/types";
import { registerAllowedActionsLoader } from "../shared/hooks";

registerAllowedActionsLoader("reservation", (client: ApiClient, id: UUID) =>
  client.crm.reservations.allowedActions(id)
);

/**
 * Филтрҳои холиро аз дархост мебарорад.
 *
 * `useCrmList` ҳолатро аз URL мегирад ва майдони «интихоб нашуда» сатри ХОЛӢ
 * аст (ҳамин тавр он аз суроға ҳазф мешавад). Ба API фиристодани `status=""`
 * дар DRF маънои «филтри холӣ» надорад — `buildQuery` сатри холиро партофта
 * метавонад, вале `active=""` то он ҷо ҳамчун калиди boolean мерасид. Ин ҷо
 * табдили ЯГОНА ва ошкоро иҷро мешавад.
 */
/**
 * Ҳолати филтрҳо чунон ки дар URL нигоҳ дошта мешавад.
 *
 * ҲАМА САТР аст ва `type`, на `interface` — ду сабаби техникӣ:
 *   * `useQueryState` танҳо `string | number | boolean` кодкунӣ мекунад ва
 *     сатри ХОЛӢ маънои «филтр гузошта нашуд»-ро дорад (чунин калид аз суроға
 *     ҳазф мешавад);
 *   * `useCrmList<TItem, TFilters extends CrmFilterValues>` аз TFilters index
 *     signature талаб мекунад, ва `interface` онро ноошкоро НАМЕГИРАД.
 */
export type ReservationFilterState = {
  ordering: string;
  search: string;
  status: string;
  reservation_type: string;
  deposit_status: string;
  project: string;
  unit: string;
  contact: string;
  assigned_to: string;
  /** `""` = ҳама, `"true"` = фаъол, `"false"` = хотимаёфта. */
  active: string;
  expires_after: string;
  expires_before: string;
};

/**
 * Пешфарзҳо — дар САТҲИ МОДУЛ, на дар бадани компонент.
 *
 * `useCrmList` онҳоро бо қимати ҷорӣ муқоиса мекунад, то калиди «пешфарз»-ро
 * аз URL ҳазф кунад; объекти нав дар ҳар render ин муқоисаро бемаъно мекард.
 *
 * `-created_at` ҳамон тартиби пешфарзи view аст — яъне саҳифаи аввал бе
 * параметри иловагӣ ҳамон чизеро мебинад, ки сервер бе он медиҳад.
 */
export const RESERVATION_FILTER_DEFAULTS: ReservationFilterState = {
  ordering: "-created_at",
  search: "",
  status: "",
  reservation_type: "",
  deposit_status: "",
  project: "",
  unit: "",
  contact: "",
  assigned_to: "",
  active: "",
  expires_after: "",
  expires_before: "",
};

/** Он чизе, ки `useCrmList` ба `fetch` медиҳад: филтрҳо + саҳифа. */
export type ReservationListQuery = ReservationFilterState & {
  page: number;
  page_size: number;
};

/** Сатри холиро ба `undefined` табдил медиҳад. */
function text(value: string): string | undefined {
  return value === "" ? undefined : value;
}

/**
 * Ҳолати саҳифаро ба филтрҳои воқеии API табдил медиҳад.
 *
 * Функсия СОФ аст: тест метавонад бе render санҷад, ки кадом калид ба сервер
 * меравад — маҳз ҳамин ҷо аксари камбудиҳои филтр пайдо мешаванд.
 */
export function toReservationFilters(query: ReservationListQuery): ReservationFilters {
  const filters: ReservationFilters = {
    page: query.page,
    page_size: query.page_size,
  };

  const ordering = text(query.ordering);
  if (ordering !== undefined) filters.ordering = ordering;
  const search = text(query.search);
  if (search !== undefined) filters.search = search;
  const status = text(query.status);
  if (status !== undefined) filters.status = status;
  const type = text(query.reservation_type);
  if (type !== undefined) filters.reservation_type = type;
  const deposit = text(query.deposit_status);
  if (deposit !== undefined) filters.deposit_status = deposit;
  const project = text(query.project);
  if (project !== undefined) filters.project = project;
  const unit = text(query.unit);
  if (unit !== undefined) filters.unit = unit;
  const contact = text(query.contact);
  if (contact !== undefined) filters.contact = contact;
  const agent = text(query.assigned_to);
  if (agent !== undefined) filters.assigned_to = agent;
  const after = text(query.expires_after);
  if (after !== undefined) filters.expires_after = after;
  const before = text(query.expires_before);
  if (before !== undefined) filters.expires_before = before;

  // `active` дар backend `BooleanFilter` аст: `true` -> бандҳои
  // объектнигоҳдоранда, `false` -> хотимаёфтаҳо, набудан -> ҳама.
  if (query.active === "true") filters.active = true;
  else if (query.active === "false") filters.active = false;

  return filters;
}

/** Як дархости рӯйхат — барои `useCrmList.fetch`. */
export function fetchReservations(
  client: ApiClient,
  query: ReservationListQuery
): Promise<Paginated<ReservationListItem>> {
  return client.crm.reservations.list(toReservationFilters(query));
}
