// Дарзи (seam) HTTP-и CRM.
//
// МУАММО: `ApiClient` як класси калон бо helper-ҳои PRIVATE аст
// (`getList`/`getOne`/`post`/`patch`/`remove`/`upload`/`withVersion`). Агар ҳар
// домени CRM ба ҳамон класс метод илова кунад, як файл ба майдони бархӯрди
// чанд муаллиф табдил меёбад ва helper-ҳои private аз берун дастрас нестанд.
//
// ҲАЛ: домен-ҳо ба КЛАСС не, балки ба ҳамин interface-и танг вобастаанд.
// `ApiClient` дар constructor як adapter-и сабук месозад (arrow-ҳо `this`-ро
// нигоҳ медоранд) ва онро ба `createCrmApi` медиҳад. Бинобар ин ҳар домен дар
// файли ҷудогонаи худ зиндагӣ мекунад ва ҳеҷ кас файли бегонаро ламс намекунад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки домен-ҳои CRM лозим доранд.
 *
 * Ин рӯйхат қасдан МАҲДУД аст: ҳар чизи иловагӣ (сарлавҳаҳо, refresh, parse-и
 * envelope-и хато) кори `ApiClient` мемонад ва домен-ҳо онро намебинанд.
 */
export interface CrmHttp {
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `GET`-и як объект ё ҷавоби ғайрисаҳифабандӣ (detail, analytics, meta). */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `POST` — сохтан ё амали домен (`/convert/`, `/mark-won/` ва ғ.). */
  post<T>(path: string, body?: unknown): Promise<T>;
  /** `PATCH` — навсозии қисман. `PUT` дар backend қасдан вуҷуд надорад. */
  patch<T>(path: string, body: unknown): Promise<T>;
  /** `DELETE` — ҷавоби 204 бе бадан. */
  del(path: string): Promise<void>;
  /** `POST`-и multipart (import-и файл, attachment). */
  upload<T>(path: string, form: FormData): Promise<T>;
  /** Ба бадан `expected_version` илова мекунад (optimistic locking). */
  withVersion<T extends object>(
    body: T,
    expectedVersion: number
  ): T & { expected_version: number };
}

/**
 * Ҳамон корро мекунад, ки `CrmHttp.withVersion`, вале ҳамчун функсияи озод.
 *
 * Барои ҷойҳое лозим аст, ки бадан пеш аз даъвати `http` сохта мешавад — масалан
 * дар тестҳо ё вақте ки чанд майдон паиҳам ҷамъ карда мешавад. Ду роҳ як натиҷа
 * медиҳанд; кадомашро истифода бурдан — салиқаи домен.
 */
export function versioned<T extends object>(
  body: T,
  expectedVersion: number
): T & { expected_version: number } {
  return { ...body, expected_version: expectedVersion };
}

// --- КОНВЕНСИЯИ ҲАР ФАЙЛИ ДОМЕН (ҳатмист — вайрон накунед) -------------------
//
//   import type { ContactDetail, ContactFilters, ContactListItem, Paginated, UUID }
//     from "@buildhub/types";
//   import type { CrmHttp } from "./http";
//
//   export function createContactsApi(http: CrmHttp) {
//     return {
//       list(params?: ContactFilters): Promise<Paginated<ContactListItem>> {
//         return http.getList<ContactListItem>("/crm/contacts/", { ...params });
//       },
//       get(id: UUID): Promise<ContactDetail> {
//         return http.get<ContactDetail>(`/crm/contacts/${id}/`);
//       },
//       archive(id: UUID, expectedVersion: number): Promise<ContactDetail> {
//         return http.post<ContactDetail>(
//           `/crm/contacts/${id}/archive/`,
//           http.withVersion({}, expectedVersion)
//         );
//       },
//     };
//   }
//   export type ContactsApi = ReturnType<typeof createContactsApi>;
//
// ҚОИДАҲО:
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар `@buildhub/types`
//   (`packages/types/src/crm/*`) ҳастанд; ин файлҳо ТАНҲО роҳ ва феъл доранд;
// * роҳҳо НИСБӢ ҳастанд — `ApiClient` префикси `/api/v1`-ро худаш дорад,
//   бинобар ин `"/crm/contacts/"`, на `"/api/v1/crm/contacts/"`;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`);
// * филтрро ҲАМЕША бо spread диҳед — `{ ...params }`, на `params`. Типҳои
//   филтр дар `@buildhub/types` бо `interface` эълон шудаанд, ва `interface`
//   index signature-и ошкоро НАМЕГИРАД, яъне бевосита ба `QueryParams`
//   (`Record<string, ...>`) дода намешавад; spread типи анонимӣ месозад, ки
//   мегирад. Ин ҳилаи услубӣ нест — бе он typecheck меафтад;
// * ҳар mutation-и объекти versioned бояд аз `http.withVersion` ё `versioned`
//   гузарад — бе `expected_version` backend 400 `expected_version_required` ва
//   бо версияи кӯҳна 409 `stale_version` бармегардонад;
// * ҳеҷ enum-и hardcode — қиматҳо аз `dictionaries` ва `/crm/meta/enums/`;
// * гузаришҳои ҳолат ҳеҷ гоҳ дар frontend ҳисоб намешаванд — `allowed-actions`.
