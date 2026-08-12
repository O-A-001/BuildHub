// Рӯйдодҳои сатҳи ПЛАТФОРМА — `GET /api/v1/platform/audit/`.
//
// Ду манбаъ дар як рӯйхат: рӯйдодҳои бе ширкат (`company IS NULL`) ва
// рӯйдодҳое, ки худи панел ё сессияи дастгирӣ сохтааст
// (`source in ("platform", "impersonation")`). Журнали дохилии ширкат ин ҷо
// НАМЕОЯД — барои он endpoint-и `apps.audit` ҳаст ва он дарвозаи tenant талаб
// мекунад.

import type { ISODateTime, UUID } from "../index";

/** `PlatformAuditEventSerializer`. */
export interface PlatformAuditEvent {
  id: UUID;
  action: string;
  category: string;
  severity: string;
  /**
   * Манбаи рӯйдод. Барои ин endpoint амалан `"platform"` ё `"impersonation"`
   * аст, вале рӯйдодҳои бе ширкат метавонанд манбаи дигар дошта бошанд —
   * бинобар ин тип `string` мемонад ва UI онро тавассути луғат мехонад.
   */
  source: string;
  company_id: UUID | null;
  actor_id: UUID | null;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  reason: string;
  metadata: Record<string, unknown>;
  occurred_at: ISODateTime;
}

/**
 * Филтрҳои `GET /platform/audit/` — маҳз ҳамон се, ки view мехонад.
 *
 * `PlatformAuditView` `action`, `severity` ва `company`-ро мегирад. Ҳеҷ
 * филтри сана НЕСТ: гузоштани `occurred_from` дар мизоҷ дархости хомӯшона
 * нодидагирифташуда месохт ва корбар фикр мекард, ки филтр кор кард.
 */
export interface PlatformAuditFilters {
  action?: string;
  severity?: string;
  /** UUID-и ширкат (номи параметр маҳз `company` аст, на `company_id`). */
  company?: UUID;
  page?: number;
  page_size?: number;
}
