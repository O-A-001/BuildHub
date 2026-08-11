// Супоридани квартира дар портали МУШТАРӢ (Phase 9.8) — `/portal/handover/`.
//
// *** ЧАРО ТАНҲО ЯК АМАЛИ НАВИШТАН ***
// `PortalHandoverViewSet.http_method_names` = `["get", "post", "head",
// "options"]` ва ягона `@action`-и он `accept/` мебошад. Ҳамаи гузаришҳои
// дигари раванд («омода», «санҷиш оғоз шуд», «нуқс ёфтем») қарори ширкатанд
// ва аз мизи кории корманд меоянд — матритсаи `TRANSITIONS` дар backend аст
// ва ин ҷо ТАКРОР намешавад.
//
// *** ЧАРО `accept` ВЕРСИЯ МЕГИРАД ***
// Ду клики паиҳам набояд ду қабул созанд. Дархости дуюм ё `stale_version`
// (409) мегирад, ё — агар ҳамон тараф аллакай қабул карда бошад —
// `customer_handover_already_accepted` (409). ҲАРДУ ҳолат барои харидор ЯК
// маъно доранд: «шумо аллакай қабул кардаед», на «хатои система».
//
// *** BLOCKER-ҳо ТАНҲО ҲАМЧУН ШУМОРА МЕОЯНД ***
// `handover_summary`-и backend `blockers_count` медиҳад, на матни онҳо: матни
// blocker барои КОРМАНД навишта шудааст ва метавонад ҷузъиёти дохилӣ
// («нуқси кушода: 3») дошта бошад.

import type {
  CustomerHandoverAcceptBody,
  CustomerHandoverDetail,
  CustomerHandoverFilters,
  CustomerHandoverListItem,
  Paginated,
  UUID,
} from "@buildhub/types";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const HANDOVER = `${PORTAL_ROOT}handover/`;

function handoverPath(handoverId: UUID): string {
  return `${HANDOVER}${handoverId}/`;
}

/** `GET /portal/handover/`, `…/{id}/` ва `…/{id}/accept/`. */
export function createPortalHandoverApi(http: CustomerPortalHttp) {
  return {
    /** Равандҳои супоридани объектҳои ман (пешфарз `-created_at`). */
    list(params?: CustomerHandoverFilters): Promise<Paginated<CustomerHandoverListItem>> {
      return http.getList<CustomerHandoverListItem>(HANDOVER, { ...params });
    },

    /**
     * Тафсилот: рӯйхати санҷиш, нуқсҳо ва ҳуҷҷатҳои НАМОЁН.
     *
     * Backend ҳангоми ҳар хониш кэши нуқсҳоро нав мекунад, бинобар ин
     * саҳифа ҳамеша ҳолати воқеиро мебинад — ҳеҷ polling лозим нест.
     */
    get(handoverId: UUID): Promise<CustomerHandoverDetail> {
      return http.get<CustomerHandoverDetail>(handoverPath(handoverId));
    },

    /**
     * `POST …/{id}/accept/` — ЯГОНА амали ХАРИДОР дар тамоми раванд.
     *
     * Версия ҲАТМист ва аз `row_version`-и худи сатр гирифта мешавад.
     * Ҷавоб тафсилоти НАВШУДА аст, бинобар ин саҳифа дархости дуюм
     * намекунад.
     */
    accept(
      handoverId: UUID,
      body: CustomerHandoverAcceptBody,
      expectedVersion: number
    ): Promise<CustomerHandoverDetail> {
      return http.post<CustomerHandoverDetail>(
        `${handoverPath(handoverId)}accept/`,
        http.withVersion(body, expectedVersion)
      );
    },
  };
}

export type PortalHandoverApi = ReturnType<typeof createPortalHandoverApi>;
