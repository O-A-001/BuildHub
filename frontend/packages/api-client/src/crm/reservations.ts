// API-и банди объект (reservation).
//
// *** РОҲҲО БЕ ПРЕФИКСИ `crm/` ***
// Ин домен app-и ҷудогонаи Django аст (`apps/reservations`), бинобар ин
// `/reservations/...`. Ҳар роҳи `/crm/reservations/...` 404 медиҳад.
//
// *** ДУ РОҲ БАРОИ ЯК АМАЛ ***
// Банди муваққатӣ ҳам бо `POST /reservations/` ва ҳам бо
// `POST /reservations/holds/` сохта мешавад — дар backend ҳарду ҳамон
// `_create_hold`-ро даъват мекунанд. Ин ҷо ЯК метод ҳаст (`createHold`) ва он
// роҳи ОШКОРО (`holds/`)-ро мегирад: номи амал дар лог ва дар DevTools фавран
// маълум мешавад, ва саҳви «POST ба рӯйхат» ғайриимкон мегардад.
//
// *** ҲАМАИ MUTATION-ҳо `expected_version` МЕХОҲАНД ***
// View пеш аз санҷиши serializer `parse_expected_version(..., required=True)`
// даъват мекунад, яъне набудани он коди устувори `expected_version_required`
// медиҳад. Барои `createHold` ин версияи ОБЪЕКТ аст (ниг. `ReservationHoldBody`),
// барои боқимонда — версияи БАНД.
//
// Ҳамаи типҳо аз `@buildhub/types` меоянд — ин ҷо ягон тип аз нав эълон
// намешавад.

import type {
  ContactRef,
  Paginated,
  ReservationAllowedActions,
  ReservationConfirmBody,
  ReservationContactLookupParams,
  ReservationConvertBody,
  ReservationConvertResult,
  ReservationDetail,
  ReservationExtendBody,
  ReservationFilters,
  ReservationHistoryFilters,
  ReservationHoldBody,
  ReservationListItem,
  ReservationStatusHistoryEntry,
  ReservationTerminateBody,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const RESERVATIONS = "/reservations/";
const CONTACTS = "/crm/contacts/";

export function createReservationsApi(http: CrmHttp) {
  return {
    /** Рӯйхати бандҳо бо филтр, ҷустуҷӯ ва саҳифабандӣ. */
    list(params?: ReservationFilters): Promise<Paginated<ReservationListItem>> {
      return http.getList<ReservationListItem>(RESERVATIONS, { ...params });
    },

    /**
     * Як банд.
     *
     * Ҷавоб ТАНҲО FK-и хом дорад (`contact`, `unit`, `assigned_to`) — номҳо дар
     * он нестанд. Саҳифаи тафсилот номи контакт ва объектро алоҳида мегирад.
     */
    get(id: UUID): Promise<ReservationDetail> {
      return http.get<ReservationDetail>(`${RESERVATIONS}${id}/`);
    },

    /**
     * Амалҳои имконпазир БА ИЛОВАИ ҳолати мӯҳлат.
     *
     * Ғайр аз `actions`/`allowed_actions` ин ҷавоб `is_expired`-и ҳисоби
     * СЕРВЕРро низ медиҳад. Маҳз ҳамин майдон ба саволи «мӯҳлат гузашт?» ҷавоб
     * медиҳад — соати браузер ҳеҷ гоҳ не.
     */
    allowedActions(id: UUID): Promise<ReservationAllowedActions> {
      return http.get<ReservationAllowedActions>(`${RESERVATIONS}${id}/allowed-actions/`);
    },

    /** Таърихи append-only-и гузаришҳои ҳолат (навтарин аввал). */
    history(
      id: UUID,
      params?: ReservationHistoryFilters
    ): Promise<Paginated<ReservationStatusHistoryEntry>> {
      return http.getList<ReservationStatusHistoryEntry>(`${RESERVATIONS}${id}/history/`, {
        ...params,
      });
    },

    /**
     * Банди муваққатӣ (soft hold) мегузорад.
     *
     * `body.expected_version` версияи ОБЪЕКТ аст. Дархост метавонад 409
     * `unit_already_reserved` (объект аллакай банд аст),
     * 409 `unit_not_available` (ҳолати объект мувофиқ нест) ё 400
     * `invalid_hold_duration` (мӯҳлат берун аз ҳадди сервер) диҳад.
     */
    createHold(body: ReservationHoldBody): Promise<ReservationDetail> {
      return http.post<ReservationDetail>(`${RESERVATIONS}holds/`, body);
    },

    /** Бандро тасдиқ мекунад; такрори дархост идемпотент аст. */
    confirm(id: UUID, body: ReservationConfirmBody): Promise<ReservationDetail> {
      return http.post<ReservationDetail>(`${RESERVATIONS}${id}/confirm/`, body);
    },

    /** Мӯҳлатро бо `hours` соати ИЛОВАГӢ дароз мекунад. */
    extend(id: UUID, body: ReservationExtendBody): Promise<ReservationDetail> {
      return http.post<ReservationDetail>(`${RESERVATIONS}${id}/extend/`, body);
    },

    /** Бандро бекор мекунад — сабаб ҳатмист. */
    cancel(id: UUID, body: ReservationTerminateBody): Promise<ReservationDetail> {
      return http.post<ReservationDetail>(`${RESERVATIONS}${id}/cancel/`, body);
    },

    /** Бандро озод мекунад — сабаб ҳатмист. */
    release(id: UUID, body: ReservationTerminateBody): Promise<ReservationDetail> {
      return http.post<ReservationDetail>(`${RESERVATIONS}${id}/release/`, body);
    },

    /**
     * Аз банди ТАСДИҚШУДА шартномаи `draft` месозад ва бандро мебандад.
     *
     * *** ЧАРО РОҲ ДАР ДОМЕНИ БАНД АСТ, НА ДАР `customers/contracts/` ***
     * Корбар ин амалро аз КОРТИ БАНД мекунад ва ҳамон ҷо `allowed-actions`-и
     * сервер-муайянро мебинад. Рӯйхати амалҳо ва худи амал бояд ЯК манбаъ
     * дошта бошанд.
     *
     * Хатоҳои имконпазир: 409 `stale_version`, 409 `reservation_not_active`
     * (банд аллакай табдил ёфтааст ё тасдиқ нашудааст), 404
     * `customer_not_found` (барои контакти банд профили портал нест).
     */
    convertToContract(
      id: UUID,
      body: ReservationConvertBody
    ): Promise<ReservationConvertResult> {
      return http.post<ReservationConvertResult>(
        `${RESERVATIONS}${id}/convert-to-contract/`,
        body
      );
    },

    /**
     * Тамосҳо барои интихоб дар шакли банд ва барои номи контакт дар тафсилот.
     *
     * *** ЧАРО ИН ҶО, НА ДАР `crm.contacts` ***
     * Домени `reservations` бе номи контакт кор карда наметавонад: шакли банд
     * муштариро интихоб мекунад, ва `ReservationSerializer` танҳо UUID медиҳад.
     * Проексияи ин ҷо ТАНГ аст — `ContactRef` (id + `display_name` +
     * `contact_type`), яъне зермаҷмӯи он чизе, ки endpoint бармегардонад, ва
     * ягон типи нав эълон намешавад. Ҳамин ҳудуд домени бандро аз тартиби
     * тайёршавии домени контактҳо мустақил нигоҳ медорад.
     *
     * Агар қабати `crm.contacts` баъдтар методҳои худро дошта бошад, ин ду
     * метод ба он равона мешаванд ва ҳеҷ саҳифа тағйир намеёбад.
     */
    contactOptions(
      params?: ReservationContactLookupParams
    ): Promise<Paginated<ContactRef>> {
      return http.getList<ContactRef>(CONTACTS, { ...params });
    },

    /** Як контакт — барои нишон додани номи муштарӣ дар саҳифаи тафсилот. */
    contact(id: UUID): Promise<ContactRef> {
      return http.get<ContactRef>(`${CONTACTS}${id}/`);
    },
  };
}

export type ReservationsApi = ReturnType<typeof createReservationsApi>;
