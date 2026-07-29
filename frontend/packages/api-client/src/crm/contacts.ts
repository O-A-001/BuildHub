// API-и контактҳои CRM — `/crm/contacts/`.
//
// Конвенсия дар `./http` ҳуҷҷатнок шудааст: роҳҳо нисбӣ ва бо `/` тамом
// мешаванд, филтр ҳамеша бо spread дода мешавад, ҳар mutation-и объекти
// versioned аз `http.withVersion` мегузарад.
//
// *** ЧАРО `timeline` МАҲЗ ИН ҶОСТ ***
// Backend endpoint-и алоҳидаи «timeline-и контакт» надорад — лентаи ягона
// `GET /crm/timeline/` аст ва мансубият бо филтри `contact=<id>` ифода
// мешавад. Гузоштани `client.crm.contacts.timeline(id)` ба саҳифаи контакт
// имкон медиҳад роҳро ТАКРОР НАКУНАД ва қоидаи «ҳеҷ `fetch` дар саҳифа»-ро
// вайрон накунад. Ҳамин коса дар `./leads` барои lead такрор мешавад.
//
// `PUT` вуҷуд надорад (`http_method_names` танҳо `get`/`post`/`patch`), ва
// `DELETE` низ: контакт бойгонӣ мешавад, на ҳазф.

import type {
  ContactArchiveBody,
  ContactDetail,
  ContactDuplicateFilters,
  ContactFilters,
  ContactListItem,
  ContactMergeBody,
  ContactRestoreBody,
  ContactWriteBody,
  Paginated,
  TimelineEvent,
  TimelineFilters,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const CONTACTS = "/crm/contacts/";
const TIMELINE = "/crm/timeline/";

export function createContactsApi(http: CrmHttp) {
  return {
    /** Рӯйхати контактҳо; бойгонӣ бе `include_archived` намоён намешавад. */
    list(params?: ContactFilters): Promise<Paginated<ContactListItem>> {
      return http.getList<ContactListItem>(CONTACTS, { ...params });
    },

    /**
     * Як контакт.
     *
     * Контакти БОЙГОНИШУДА низ бо ID дастрас мемонад — вагарна барқарорсозӣ
     * ғайриимкон мешуд.
     */
    get(id: UUID): Promise<ContactDetail> {
      return http.get<ContactDetail>(`${CONTACTS}${id}/`);
    },

    /**
     * Контакти нав.
     *
     * Бе `force` дубликат 409 `duplicate_contact` бо рӯйхати номзадҳо медиҳад
     * (`ContactDuplicateDetails`) — форма бояд онро ҳамчун ОГОҲӢ нишон диҳад,
     * на ҳамчун хатои марговар.
     */
    create(body: ContactWriteBody): Promise<ContactDetail> {
      return http.post<ContactDetail>(CONTACTS, body);
    },

    /**
     * Навсозии қисман.
     *
     * `expected_version` дар БАДАН меравад, на дар сарлавҳа: view онро аз
     * `request.data` мехонад (`parse_expected_version`). Навсозӣ низ метавонад
     * дубликат созад, бинобар ин ҳамон қоидаи `force` кор мекунад.
     */
    update(id: UUID, body: ContactWriteBody, expectedVersion: number): Promise<ContactDetail> {
      return http.patch<ContactDetail>(`${CONTACTS}${id}/`, http.withVersion(body, expectedVersion));
    },

    /** Ба бойгонӣ бурдан (soft) — сабаб тавсия мешавад. */
    archive(id: UUID, body: ContactArchiveBody): Promise<ContactDetail> {
      return http.post<ContactDetail>(`${CONTACTS}${id}/archive/`, body);
    },

    /** Аз бойгонӣ баргардонидан. */
    restore(id: UUID, body: ContactRestoreBody): Promise<ContactDetail> {
      return http.post<ContactDetail>(`${CONTACTS}${id}/restore/`, body);
    },

    /**
     * Контактҳои эҳтимолан такрории ҳамин контакт.
     *
     * Ҷустуҷӯ аз constraint-и база ФАРОХТАР аст: ҳамон рақам метавонад дар
     * контакти дигар телефони дуюм бошад — барои оператор ин ҳам дубликат аст.
     */
    duplicates(id: UUID, params?: ContactDuplicateFilters): Promise<Paginated<ContactListItem>> {
      return http.getList<ContactListItem>(`${CONTACTS}${id}/duplicates/`, { ...params });
    },

    /**
     * Муттаҳидсозӣ: `sourceId` ба ҳамин контакт (ҳадаф) ҳамроҳ мешавад.
     *
     * ҲАРДУ version дар бадананд (`expected_version` — ҳадаф,
     * `expected_source_version` — манбаъ), бинобар ин `withVersion` ин ҷо
     * истифода НАМЕШАВАД: даъваткунанда бояд ҳардуяшро ошкоро диҳад ва ҳеҷ
     * яке хомӯшона гузошта нашавад.
     */
    merge(id: UUID, body: ContactMergeBody): Promise<ContactDetail> {
      return http.post<ContactDetail>(`${CONTACTS}${id}/merge/`, body);
    },

    /** Лентаи рӯйдодҳои ҳамин контакт (`GET /crm/timeline/?contact=<id>`). */
    timeline(id: UUID, params?: TimelineFilters): Promise<Paginated<TimelineEvent>> {
      return http.getList<TimelineEvent>(TIMELINE, { ...params, contact: id });
    },
  };
}

export type ContactsApi = ReturnType<typeof createContactsApi>;
