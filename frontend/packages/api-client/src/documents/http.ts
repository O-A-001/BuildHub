// Дарзи (seam) HTTP-и МАРКАЗИ ҲУҶҶАТ — ҳамон нақшаи `integrations/http.ts`.
//
// Домен ба класси `ApiClient` вобаста НЕСТ: он танҳо ҳамин interface-и тангро
// мебинад. `ApiClient` дар constructor adapter-и сабук месозад (arrow-ҳо
// `this`-ро нигоҳ медоранд) ва онро ба `createDocumentsApi` медиҳад.

import type { Paginated } from "@buildhub/types";
import type { QueryParams } from "../index";

/**
 * Ҳамаи амалиётҳои HTTP, ки маркази ҳуҷҷат лозим дорад.
 *
 * *** ЧАРО ҲАМ `get` ВА ҲАМ `getList` ***
 * Ду сарҳад ҷавоби ҒАЙРИсаҳифабандӣ медиҳанд — `GET /kinds/` (массиви оддӣ,
 * `APIView`) ва `GET /approvals/inbox/` (объекти ҳамвор бо `items`). Даъвати
 * `getList` дар ҷои онҳо `data.results`-и ҳамеша `undefined` медод ва каталог
 * ХОЛӢ менамуд — маҳз ҳамон камбудии `integrations/scopes/`.
 *
 * *** ЧАРО `del` БАДАН МЕГИРАД ***
 * `ApprovalDelegationViewSet.destroy` бекоркунист, на ҳазф, ва
 * `expected_version`-ро НАМЕХОНАД — вале қарордоди ЯГОНАИ лоиҳа (`remove(path,
 * body)`) нигоҳ дошта мешавад: ҳар `expected_version`-и Phase 5–11 аз БАДАН
 * хонда мешавад (`parse_expected_version(request.data)`), на аз query. Seam-и
 * бе бадан ҳар mutation-и ояндаро хомӯшона ба `400 expected_version_required`
 * мебурд.
 *
 * *** ЧАРО `post` КАЛИДИ ИДЕМПОТЕНТӢ МЕГИРАД ***
 * `POST /delegations/`, `POST /delegations/{id}/revoke/` ва
 * `POST /approvals/{kind}/{id}/decide/` бо `@idempotent(..., required=False)`
 * пӯшидаанд. Калид ИХТИЁРИСТ (бе он 400 намебарояд), вале фиристодани он
 * такрори шабакавии қарори тасдиқро безарар мекунад — маҳз он ҷое, ки такрор
 * қиматтарин аст.
 */
export interface DocumentsHttp {
  /** `GET`-и ҷавоби ғайрисаҳифабандӣ — каталоги навъҳо ва сабад. */
  get<T>(path: string, params?: QueryParams): Promise<T>;
  /** `GET`-и рӯйхати саҳифабандишуда. */
  getList<T>(path: string, params?: QueryParams): Promise<Paginated<T>>;
  /** `POST` бо сарлавҳаи ИХТИЁРИИ `Idempotency-Key`. */
  post<T>(path: string, body?: unknown, idempotencyKey?: string): Promise<T>;
  patch<T>(path: string, body: unknown): Promise<T>;
  /** `DELETE` бо БАДАНи ихтиёрӣ — ниг. эзоҳи боло. */
  del(path: string, body?: unknown): Promise<void>;
  /**
   * `GET`-и ҷавоби ҒАЙРИ-JSON — ҳозир ЯГОНА истеъмолкунанда `export/` аст.
   *
   * *** ЧАРО СЕАМИ ҶУДО, НА `get<string>` ***
   * `get` ҷавобро ҳамчун JSON таҳлил мекунад ва CSV-ро бо `internal_error`
   * мепартояд. Вале сабаби асосӣ дигар аст: содирот на танҳо БАДАН, балки
   * СAРЛАВҲАҲОро низ лозим дорад (`X-Export-Truncated` ва ғ.), ва `get` онҳоро
   * умуман намебинад. Хатои сервер ҳамоно JSON аст ва ҳамон лифофаро мегирад.
   */
  download(path: string, params?: QueryParams): Promise<DocumentsRawFile>;
}

/**
 * Ҷавоби файлии хом.
 *
 * `headers` луғати ХУРДҲАРФ аст: `Headers.get` регистрро нодида мегирад, вале
 * дубли тест ва `Object.keys` — не. Як ҷои нормализатсия аз даҳ муқоисаи
 * `"X-Export-Rows"` / `"x-export-rows"` дар код беҳтар аст.
 *
 * Сарлавҳаи НАРАСИДА умуман дар луғат НЕСТ — ин маҳз ҳолати cross-origin аст
 * (`CORS_EXPOSE_HEADERS` дар танзимот нест) ва мизоҷ бояд онро аз «қимати
 * сифр» фарқ кунад.
 */
export interface DocumentsRawFile {
  content: string;
  /** Сатри холӣ = `Content-Disposition` нарасид. */
  filename: string;
  headers: Record<string, string>;
}

/**
 * Решаи ЯГОНАи домен — `apps/common/api/urls_v1.py` ҳамаи роҳҳои Phase 13-ро
 * зери як префикс мегузорад (`apps.documents.urls`).
 */
export const DOCUMENTS_ROOT = "/documents/";

/**
 * `GET /api/v1/documents/kinds/` — каталоги 25 навъ (`document.register_view`).
 *
 * Роҳи СОБИТ ва ҲАТМАН пеш аз роҳи «холӣ» меистад — ниг. docstring-и
 * `apps/documents/urls.py`.
 */
export const DOCUMENTS_KINDS_ROOT = `${DOCUMENTS_ROOT}kinds/`;

/** `GET /api/v1/documents/search/?q=` — `document.search`, throttle 60/дақиқа. */
export const DOCUMENTS_SEARCH_ROOT = `${DOCUMENTS_ROOT}search/`;

/**
 * `GET /api/v1/documents/export/` — `document.export`, throttle 10/дақиқа.
 *
 * Ҷавоб CSV-и ҷараёнист, на JSON — ниг. `DocumentsHttp.download`.
 */
export const DOCUMENTS_EXPORT_ROOT = `${DOCUMENTS_ROOT}export/`;

/**
 * `GET /api/v1/documents/approval-kinds/` — реестри навъҳои САБАД.
 *
 * ДУ калимаи ҷудо аз `kinds/` қасдан аст: он реестри ФЕҲРИСТ аст (25 навъи
 * файлдор), ин — реестри ТАСДИҚ (нӯҳ навъ, ки ҳафттояшон умуман файл надоранд).
 * Як роҳи `kinds/?with_approval=true` ду маънои тамоман гуногунро дар як
 * ҷавоб омехта мекард.
 */
export const DOCUMENTS_APPROVAL_KINDS_ROOT = `${DOCUMENTS_ROOT}approval-kinds/`;

/** `/api/v1/documents/delegations/` — `approval.delegate_manage`. */
export const DOCUMENTS_DELEGATIONS_ROOT = `${DOCUMENTS_ROOT}delegations/`;

/** `GET /api/v1/documents/approvals/inbox/` — `approval.inbox_view`. */
export const DOCUMENTS_APPROVALS_INBOX_ROOT = `${DOCUMENTS_ROOT}approvals/inbox/`;

/** Решаи қарорҳо: `approvals/{kind}/{document_id}/decide/`. */
export const DOCUMENTS_APPROVALS_ROOT = `${DOCUMENTS_ROOT}approvals/`;

/** Сарлавҳаи идемпотентӣ — ҳамон номе, ки `apps/common/idempotency.py` мехонад. */
export const DOCUMENTS_IDEMPOTENCY_HEADER = "Idempotency-Key";

// --- КОНВЕНСИЯИ ФАЙЛҲОИ ИН ДОМЕН -------------------------------------------
// * ҳеҷ типро ин ҷо аз нав эълон накунед — ҳамаашон дар
//   `packages/types/src/documents/*` ҳастанд;
// * ҳар роҳ бо `/` тамом мешавад (Django `APPEND_SLASH`) — тести contract
//   инро месанҷад;
// * ЯГОНА mutation-и домен, ки `expected_version`-ро ҲАТМӢ мегирад,
//   `PATCH /delegations/{id}/` аст. Барои `revoke/` он ихтиёрист ва барои
//   `decide/` танҳо навъҳои дорои `needs_expected_version` онро талаб мекунанд.
