// Истифодаи ҳудудҳо (Phase 11.10) — `GET /api/v1/usage/`.
//
// *** ЧАРО РОҲ `usage/` АСТ, НА `subscriptions/usage/` ***
// `apps/subscriptions/urls.py` онро маҳз ҳамчун `path("usage/", UsageView…)`
// эълон мекунад ва блок дар `urls_v1.py` бо префикси ХОЛӢ сабт мешавад.
// Тахмини «мантиқан он бояд дар паҳлӯи `subscriptions/current/` бошад» ҳар
// дархостро 404 мекард — тести қарордод роҳро бо худи `urls.py` мебандад.
//
// *** ЧАРО ФОИЗ АЗ СЕРВЕР МЕОЯД ***
// `UsageView` `percent`-и БУТУНРО худаш ҳисоб мекунад (`current * 100 //
// limit`) ва барои ҳудуди `None` онро `None` мемонад. Ҳисоби такрорӣ дар
// клиент ду рақами гуногунро медод (гирдкунии дигар), ва корбар дар ду
// саҳифа ду фоизи гуногунро мебинад. Мизоҷ ҳеҷ чизро аз нав намешуморад.
//
// ЭЗОҲ ДАР БОРАИ ТАЪРИХ: то мавҷи биллинг ин файл ду ҷавобро (`entitlements/`
// + `plans/features/`) дар клиент мепайваст, зеро ягон endpoint-и истифода
// вуҷуд надошт. Он функсияи таркибӣ (`composeUsage`) НЕСТ карда шуд —
// нигоҳ доштани ҳарду роҳ ду манбаи ҳақиқат месохт.

import type { SaasUsage } from "@buildhub/types";
import { SAAS_USAGE_ROOT, type SaasHttp } from "./http";

export function createSaasUsageApi(http: SaasHttp) {
  return {
    /**
     * `GET /api/v1/usage/` — иҷозати `usage.view`.
     *
     * Ҷавоб ҳамеша ПУРРА аст: ҳар коди `LIMIT_CODES` ҳозир аст, ҳатто агар
     * план онро надошта бошад. `limit === null` = бемаҳдудият ва дар ҳамон
     * ҳолат `percent` низ `null` мешавад.
     */
    overview: () => http.get<SaasUsage>(SAAS_USAGE_ROOT),
  };
}

export type SaasUsageApi = ReturnType<typeof createSaasUsageApi>;
