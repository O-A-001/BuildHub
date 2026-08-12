// Узвияти ПЛАТФОРМА — `GET|POST /platform/members/`, `DELETE /members/{id}/`.

import type {
  Paginated,
  PlatformMemberFilters,
  PlatformMembership,
  PlatformMembershipCreateBody,
  PlatformMembershipRevokeBody,
  UUID,
} from "@buildhub/types";
import { PLATFORM_MEMBERS_ROOT, type PlatformHttp } from "./http";

export function createPlatformMembersApi(http: PlatformHttp) {
  return {
    /**
     * `GET /platform/members/`.
     *
     * `active` танҳо ҳангоми қимати `"true"` кор мекунад
     * (`request.query_params.get("active") == "true"`), яъне `active=false`
     * дар backend ҲЕҶ маъно надорад ва ҳама сатрҳо бармегарданд. Мо онро
     * бетағйир мегузаронем: «мулоим кардани» рафтори сервер дар мизоҷ
     * саҳифаро аз ҳақиқат дур мекард.
     */
    list(filters: PlatformMemberFilters = {}): Promise<Paginated<PlatformMembership>> {
      return http.getList<PlatformMembership>(PLATFORM_MEMBERS_ROOT, {
        active: filters.active,
        page: filters.page,
        page_size: filters.page_size,
      });
    },

    /**
     * `POST /platform/members/` — 201.
     *
     * Ин ЯГОНА роҳи додани ҳақи платформа аст. Он `platform.company_manage`
     * талаб мекунад, ки танҳо `super_admin` дорад — сарҳади асосии зидди
     * эскалатсияи имтиёз. Корбари номавҷуд 404 (`Корбар ёфт нашуд`), нақши
     * номаълум `platform_role_invalid` медиҳад.
     */
    create(body: PlatformMembershipCreateBody): Promise<PlatformMembership> {
      return http.post<PlatformMembership>(PLATFORM_MEMBERS_ROOT, body);
    },

    /**
     * `DELETE /platform/members/{id}/` — бекор кардани узвият.
     *
     * *** ЧАРО САБАБ ДАР БАДАН МЕРАВАД ***
     * View `request.data.get("reason", "") or "revoked"` мехонад, яъне
     * `?reason=` дар query умуман хонда НАМЕШАВАД. Бе бадан сатри таърих
     * ҳамеша «revoked» мегирифт ва саволи «чаро ҳақи ин корбар бекор шуд»
     * ҷавоб намеёфт.
     *
     * Сатр ҳеҷ гоҳ ҳазф намешавад: `revoke()` онро мебандад ва сабабро нигоҳ
     * медорад — бинобар ин ҷавоб `void` аст, вале дар база таърих мемонад.
     */
    revoke(membershipId: UUID, body: PlatformMembershipRevokeBody = {}): Promise<void> {
      return http.del(`${PLATFORM_MEMBERS_ROOT}${membershipId}/`, body);
    },
  };
}

export type PlatformMembersApi = ReturnType<typeof createPlatformMembersApi>;
