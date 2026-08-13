// Сессияи дастгирӣ (impersonation) — §19.
//
// *** ЧАРО ФАЙЛИ ҶУДО, БАР ХИЛОФИ БОҚИИ ДОМЕН ***
// Ҳамон далели `backend/apps/platform_admin/views_support.py`: ин ягона ҷои
// лоиҳа аст, ки токени як корбар ба дасти корбари дигар меафтад. Дар як файл
// бо «шумориши ширкатҳо» гузоштани он диққати review-ро тақсим мекард.

import type {
  Paginated,
  SupportSession,
  SupportSessionCreateBody,
  SupportSessionEndBody,
  SupportSessionFilters,
  SupportSessionToken,
  UUID,
} from "@buildhub/types";
import { SUPPORT_SESSION_MAX_TTL_MINUTES } from "@buildhub/types";
import { PLATFORM_SUPPORT_SESSIONS_ROOT, type PlatformHttp } from "./http";

/**
 * Хатои МАҲАЛЛӢ, ки пеш аз шабака партофта мешавад.
 *
 * *** ЧАРО САНҶИШИ КЛИЕНТӢ ИН ҶО ҲАСТ, ҲОЛ ОН КИ СЕРВЕР ҲАМ МЕСАНҶАД ***
 * Дархости кушодани сессия дар scope-и `platform_impersonate` меравад —
 * сахттарин throttle-и тамоми система. Фиристодани дархосте, ки СОҲИБИ ХУД
 * медонад ноком мешавад (TTL 120 дақиқа), як «тир»-и ин ҳадди камро бефоида
 * мехӯрад ва оператор дар лаҳзаи зарурӣ бе имконият мемонад. Санҷиш дархостро
 * умуман нафиристодан аст, на «беҳтар кардани UX».
 *
 * Коди хато АЙНАН ҳамон коди backend аст (`support_session_ttl_invalid`), то
 * қабати i18n ҳарду ҳолатро бо ҲАМОН матн нишон диҳад.
 */
export class SupportSessionTtlRangeError extends Error {
  readonly code = "support_session_ttl_invalid";
  readonly maxTtlMinutes = SUPPORT_SESSION_MAX_TTL_MINUTES;

  constructor(value: number) {
    super(
      `ttl_minutes=${value} берун аз ҳудуди 1..${SUPPORT_SESSION_MAX_TTL_MINUTES} аст.`
    );
    this.name = "SupportSessionTtlRangeError";
  }
}

export function createPlatformSupportSessionsApi(http: PlatformHttp) {
  return {
    /** `GET /platform/support-sessions/` — чор филтр, ҳамаашон ихтиёрӣ. */
    list(filters: SupportSessionFilters = {}): Promise<Paginated<SupportSession>> {
      return http.getList<SupportSession>(PLATFORM_SUPPORT_SESSIONS_ROOT, {
        company: filters.company,
        actor: filters.actor,
        target_user: filters.target_user,
        // `live` танҳо ҳангоми `"true"` кор мекунад — ҳамон рафтори
        // `request.query_params.get("live") == "true"`.
        live: filters.live,
        page: filters.page,
        page_size: filters.page_size,
      });
    },

    /**
     * `POST /platform/support-sessions/` — 201 бо сатр + ҷуфти токен.
     *
     * `refresh` илова бар бадан ба cookie-и `bh_support_refresh` бо роҳи
     * `/api/v1/platform/` меравад. Консол ин токенро ИСТИФОДА НАМЕБАРАД: он
     * сессияро мекушояд, сабт мешавад ва тамом — ниг. эзоҳи
     * `SupportSessionToken`.
     *
     * TTL пеш аз шабака санҷида мешавад (ниг. `SupportSessionTtlRangeError`).
     * Ҳамаи қарорҳои дигар дар сервер мемонанд: худ-impersonation, ҳадафи
     * корманди платформа, ширкати ғайрифаъол ва `read_only=false` бе
     * `platform.impersonate_write` ҳамаашон `impersonation_not_allowed`
     * медиҳанд ва такрори он мантиқ дар мизоҷ ду манбаи ҳақиқат месохт.
     */
    create(body: SupportSessionCreateBody): Promise<SupportSessionToken> {
      const ttl = body.ttl_minutes;
      if (ttl !== undefined && (!Number.isInteger(ttl) || ttl <= 0 || ttl > SUPPORT_SESSION_MAX_TTL_MINUTES)) {
        return Promise.reject(new SupportSessionTtlRangeError(ttl));
      }
      return http.post<SupportSessionToken>(PLATFORM_SUPPORT_SESSIONS_ROOT, body);
    },

    /**
     * `POST /platform/support-sessions/{id}/end/` — бастани сессия.
     *
     * Идемпотент: такрори дархост бехатар аст (`SupportSession.end()` сатри
     * аллакай бастаро даст намерасонад). Ҷавоб cookie-ҳои `bh_support_*`-ро
     * тоза мекунад.
     */
    end(sessionId: UUID, body: SupportSessionEndBody = {}): Promise<SupportSession> {
      return http.post<SupportSession>(
        `${PLATFORM_SUPPORT_SESSIONS_ROOT}${sessionId}/end/`,
        body
      );
    },
  };
}

export type PlatformSupportSessionsApi = ReturnType<typeof createPlatformSupportSessionsApi>;
