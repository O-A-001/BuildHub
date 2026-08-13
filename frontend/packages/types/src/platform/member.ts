// Узвияти ПЛАТФОРМА — `GET|POST /platform/members/`, `DELETE /members/{id}/`.
//
// Ин ягона роҳи додани ҳақи платформа аст ва он `platform.company_manage`
// талаб мекунад, ки танҳо `super_admin` дорад. Яъне `support`/`billing`
// наметавонанд ҳақи худро баланд бардоранд — сарҳади асосии зидди эскалатсияи
// имтиёз (ниг. docstring-и `PlatformMemberListView`).

import type { ISODateTime, UUID } from "../index";
import type { PlatformRole } from "./common";

/** `PlatformMembershipSerializer`. */
export interface PlatformMembership {
  id: UUID;
  user_id: UUID;
  /** `source="user.email"` — метавонад холӣ бошад. */
  user_email: string;
  role: PlatformRole;
  is_active: boolean;
  granted_by_id: UUID | null;
  granted_at: ISODateTime;
  revoked_at: ISODateTime | null;
  revoke_reason: string;
  note: string;
}

/**
 * Бадани `POST /platform/members/` — `PlatformMembershipCreateSerializer`.
 *
 * `role` `ChoiceField(choices=sorted(PLATFORM_PERMISSIONS))` аст, яъне
 * маҳдудияти он ҳамон се калиди ҷадвали нақшҳост. Тип `PlatformRole`
 * мегирад — ҳар қимати дигар ҳатто то шабака намерасад.
 */
export interface PlatformMembershipCreateBody {
  user_id: UUID;
  role: PlatformRole;
  note?: string;
}

/**
 * Бадани `DELETE /platform/members/{id}/`.
 *
 * View `request.data.get("reason", "") or "revoked"` мехонад — сабаб
 * ихтиёрист ва набудани он ба `"revoked"` табдил меёбад. Ин ҷо он қасдан
 * ихтиёрӣ мемонад, бар хилофи `PlatformSuspendBody`: бекор кардани узвияти
 * платформа ҳеҷ ширкатро хомӯш намекунад ва сервис сабабро талаб намекунад.
 */
export interface PlatformMembershipRevokeBody {
  reason?: string;
}

/** Филтрҳои `GET /platform/members/` — танҳо якто дар backend ҳаст. */
export interface PlatformMemberFilters {
  /** `"true"` -> танҳо узвиятҳои ЗИНДА (`is_active` ва `revoked_at IS NULL`). */
  active?: boolean;
  page?: number;
  page_size?: number;
}
