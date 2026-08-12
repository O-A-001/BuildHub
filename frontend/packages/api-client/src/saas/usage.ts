// Истифодаи ҳудудҳо — `GET /api/v1/usage/` (11.10) ва `GET /api/v1/usage/history/`
// (11.32).
//
// *** ДУ ҶАВОБ, ДУ МАЪНО — ва ҳеҷ гоҳ омехта намешаванд ***
// `overview` рақами ЛАҲЗАВист (resolver аз ҷадвалҳои зинда мехонад);
// `history` рақами ТАЪРИХист (`UsageSnapshot`-и шабона). Онҳо метавонанд як
// рӯз фарқ кунанд ва маҳз барои ҳамин ҷавоби `history` майдони ОШКОРИ
// `source` дорад. Ҳисоби «нуқтаи охирини таърих = ҳозира» дар мизоҷ ду
// рақами гуногунро ҳамчун хатои система менамуд.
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

import type { LimitCodeLike, SaasUsage, SaasUsageHistory, SaasUsageWindow } from "@buildhub/types";
import { SAAS_USAGE_HISTORY_ROOT, SAAS_USAGE_ROOT, type SaasHttp } from "./http";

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

    /**
     * `GET /api/v1/usage/history/?metric=&window=` — иҷозати `usage.view`.
     *
     * *** ЧАРО ҲАРДУ ПАРАМЕТР ИХТИЁРӢ МЕМОНАНД ***
     * Backend пешфарзи худро дорад (`metric=users`, `window=30d`) ва график
     * бе параметр бояд чизи маънодор нишон диҳад. Такрори пешфарз дар мизоҷ
     * ду манбаи ҳақиқат месохт: тағйири пешфарзи сервер он гоҳ хомӯшона
     * бемаъно мешуд.
     *
     * Калиди ношинос ХОМӮШ намемонад: сервер `usage_metric_unknown` /
     * `usage_window_invalid` (ҳарду 422) бо рӯйхати пурраи қиматҳо дар
     * `details` бармегардонад.
     */
    history: (params: { metric?: LimitCodeLike; window?: SaasUsageWindow } = {}) =>
      http.get<SaasUsageHistory>(SAAS_USAGE_HISTORY_ROOT, {
        metric: params.metric,
        window: params.window,
      }),
  };
}

export type SaasUsageApi = ReturnType<typeof createSaasUsageApi>;
