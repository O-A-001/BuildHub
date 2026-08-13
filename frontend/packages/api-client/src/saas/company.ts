// Танзимоти ШИРКАТ ва идораи АЪЗОЁН — бахши `/settings/company/**`.
//
// Ин ҷо ҳеҷ endpoint-и НАВ нест: ҳамаи чор захира аз фазаҳои пешин мераванд
// (`companies/current/`, `memberships/…`, `invitations/`, `roles/`). Онҳо
// маҳз дар ҳамин домен ҷамъ карда мешаванд, зеро ЯГОНА саҳифаҳое, ки онҳоро
// мехонанд, саҳифаҳои танзимоти платформа мебошанд — ва аз ин рӯ тести
// қарордоди ҳамин домен онҳоро бо `urls.py`-ҳои мувофиқ месанҷад.
//
// *** ЧАРО ИН ҶО `expected_version` НЕСТ ***
// `CurrentCompanyView.patch` ва ҳамаи action-ҳои `MembershipViewSet` версияро
// НАМЕХОНАНД: ин моделҳо `row_version` надоранд. Илова кардани майдони
// `expected_version` ба бадан онро ба serializer-и бегона мефиристод — DRF
// онро хомӯшона мепартояд ва хонанда фикр мекард, ки қулфи оптимистӣ кор
// мекунад.

import type {
  AssignRolesBody,
  CompanyProfile,
  CompanyUpdateBody,
  Invitation,
  InvitationCreateBody,
  Membership,
  RoleSummary,
  UUID,
} from "@buildhub/types";
import type { QueryParams } from "../index";
import {
  SAAS_COMPANY_ROOT,
  SAAS_INVITATIONS_ROOT,
  SAAS_MEMBERSHIPS_ROOT,
  SAAS_ROLES_ROOT,
  type SaasHttp,
} from "./http";

export function createSaasCompanyApi(http: SaasHttp) {
  return {
    /** `GET /api/v1/companies/current/` — иҷозати `company.view`. */
    current: () => http.get<CompanyProfile>(`${SAAS_COMPANY_ROOT}current/`),

    /**
     * `PATCH /api/v1/companies/current/` — иҷозати `company.manage_settings`.
     *
     * Диққат: ин `company.manage`-и навигатсия НЕСТ. Ду коди ҷудо, ва гейти
     * саҳифаи «Ширкат» маҳз `company.manage_settings`-ро месанҷад — вагарна
     * корбар формаро мекушод ва ҳангоми нигоҳ доштан 403 мегирифт.
     */
    update: (body: CompanyUpdateBody) =>
      http.patch<CompanyProfile>(`${SAAS_COMPANY_ROOT}current/`, body),
  };
}

export function createSaasMembersApi(http: SaasHttp) {
  return {
    /** `GET /api/v1/memberships/` — саҳифабандишуда (`DefaultRouter`). */
    list: (params?: QueryParams) => http.getList<Membership>(SAAS_MEMBERSHIPS_ROOT, params),

    /**
     * `GET /api/v1/roles/` — нақшҳои системавӣ + нақшҳои ХУДИ ширкат.
     *
     * Рӯйхат барои интихобгари нақш лозим аст. Он ҳеҷ гоҳ дар frontend
     * филтр НАМЕШАВАД: кадом нақшро корбар дода метавонад, танҳо
     * `authz.can_assign_role` медонад ва ҷавоби он аз рӯи узвияти
     * даъваткунанда, нақши ҳадаф ва иҷозатҳои ҳарду ҳисоб мешавад — такрори
     * он дар клиент дер ё зуд аз асл дур мешуд.
     */
    roles: (params?: QueryParams) => http.getList<RoleSummary>(SAAS_ROLES_ROOT, params),

    /**
     * `POST /api/v1/memberships/{id}/suspend/` — иҷозати `membership.suspend`.
     *
     * `protect_last_owner` метавонад 422 `business_rule_violation` бо
     * `details.rule = "membership.last_owner_protected"` диҳад.
     */
    suspend: (id: UUID) => http.post<Membership>(`${SAAS_MEMBERSHIPS_ROOT}${id}/suspend/`),

    /** `POST /api/v1/memberships/{id}/activate/` — иҷозати `membership.update`. */
    activate: (id: UUID) => http.post<Membership>(`${SAAS_MEMBERSHIPS_ROOT}${id}/activate/`),

    /**
     * `POST /api/v1/memberships/{id}/revoke/` — иҷозати `membership.revoke`.
     *
     * Ҳамон ҳимояи охирин соҳиб — ниг. `suspend`.
     */
    revoke: (id: UUID) => http.post<Membership>(`${SAAS_MEMBERSHIPS_ROOT}${id}/revoke/`),

    /**
     * `POST /api/v1/memberships/{id}/roles/` — иҷозати `role.assign`.
     *
     * Дархосте, ки ҲЕҶ нақш надод, рад аст, на муваффақияти хомӯш: сервер
     * 403 бо `details.refused_roles` мепартояд. UI бояд маҳз ҳамин рӯйхатро
     * нишон диҳад, вагарна корбар «сабз шуд, вале чизе тағйир наёфт»-ро
     * мебинад.
     */
    assignRoles: (id: UUID, body: AssignRolesBody) =>
      http.post<Membership>(`${SAAS_MEMBERSHIPS_ROOT}${id}/roles/`, body),

    /**
     * `POST /api/v1/invitations/` — иҷозати `membership.invite` (201).
     *
     * ДУ дарвоза пеш аз мантиқ: тасдиқи email (403
     * `email_verification_required`) ва `can_invite_with_role` (403 бо
     * `details.reason = "role_assignment_not_permitted"`).
     *
     * *** ЧАРО `idempotencyKey` ҲАТМИСТ ***
     * `InvitationCreateView.post` бо `@idempotent("invitation_create")` пӯшида
     * шудааст: бе сарлавҳа сервер ФАВРАН 400 `idempotency_key_missing` медиҳад
     * ва ҳеҷ даъватнома фиристода намешавад. Аргумент қасдан ихтиёрӣ НЕСТ —
     * маҳз ҳамон «ихтиёрӣ» буд, ки тугмаи «Даъват кардан»-и
     * `/settings/company/members`-ро дар ҳар кӯшиш мешикаст, дар ҳоле ки
     * TypeScript ҳеҷ чиз намегуфт.
     */
    invite: (body: InvitationCreateBody, idempotencyKey: string) =>
      http.post<Invitation>(SAAS_INVITATIONS_ROOT, body, idempotencyKey),
  };
}

export type SaasCompanyApi = ReturnType<typeof createSaasCompanyApi>;
export type SaasMembersApi = ReturnType<typeof createSaasMembersApi>;
