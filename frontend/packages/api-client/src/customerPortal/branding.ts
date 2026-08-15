// Брендинги ширкат ва реестри каналҳо дар портал (Phase 16).
//
// Ду даъвати ФАҚАТ-ХОНДАНӢ, ки як хосияти муштарак доранд: НОКОМИИ ҳеҷ яке
// набояд кабинетро бишканад. Ҳарду ба ҳолати «ҳанӯз намедонем» меафтанд ва
// саҳифа ҳамон чизеро нишон медиҳад, ки бе онҳо нишон медод.
//
// *** ЧАРО ``branding`` ҲАРГИЗ НАМЕПАРТОЯД ***
// Сарлавҳаи кабинет аз ин ҷавоб вобаста нест — вай номи худро аз `@buildhub/i18n`
// дорад. Агар як `GET`-и брендинг (шабака, 403-и профили басташуда, 500)
// саҳифаро мепартофт, харидор ба ҷои кабинет экрани хатоӣ мегирифт — ва ин ба
// хотири ЛОГОТИП мебуд. `null` маънои «брендинг нест» дорад ва саҳифа ба номи
// ҷории i18n мефарояд.
//
// *** ЧАРО ``channels`` РЕЕСТРИ FALLBACK-и БАСТА МЕДИҲАД ***
// Ҳамон қарори `createNotificationsApi().channels()` ва ҳамон код: то
// тасдиқи СЕРВЕР ҳеҷ канал корӣ ҳисоб намешавад (`resolved: false`). Тахмини
// хушбинона маҳз ҳамон чекбокси ваъдадиҳандаест, ки харидорро фиреб медод.

import type { NotificationChannelRegistry, PortalBranding } from "@buildhub/types";
import {
  fallbackChannelRegistry,
  readChannelRegistry,
} from "../notifications/capability";
import { PORTAL_ROOT, type CustomerPortalHttp } from "./http";

const BRANDING = `${PORTAL_ROOT}branding/`;
const CHANNELS = `${PORTAL_ROOT}channels/`;

/** `GET /portal/branding/` — ном, логотип ва ранги ширкат. */
export function createPortalBrandingApi(http: CustomerPortalHttp) {
  return {
    /**
     * Брендинг, ё `null` агар сервер онро надиҳад.
     *
     * `null` ҳолати ОДДӢ аст, на хато: ширкате, ки сайти оммавӣ надорад,
     * ҳамоно кабинети кории худро дорад.
     */
    get: async (): Promise<PortalBranding | null> => {
      try {
        return await http.get<PortalBranding>(BRANDING);
      } catch {
        return null;
      }
    },
  };
}

/** `GET /portal/channels/` — ҳолати ВОҚЕИИ каналҳои таҳвил дар ин насб. */
export function createPortalChannelsApi(http: CustomerPortalHttp) {
  return {
    /**
     * Реестр ҲАМРОҲИ манбаи он.
     *
     * `resolved: false` -> ҷавоб аз сервер наомад ва мизоҷ ҳеҷ каналро корӣ
     * эълон намекунад. Ҳамон `readChannelRegistry`-и кабинети корманд
     * истифода мешавад: як реестри Python — як хонандаи мизоҷ.
     */
    list: async (): Promise<NotificationChannelRegistry> => {
      try {
        return readChannelRegistry(await http.get<unknown>(CHANNELS));
      } catch {
        return fallbackChannelRegistry();
      }
    },
  };
}

export type PortalBrandingApi = ReturnType<typeof createPortalBrandingApi>;
export type PortalChannelsApi = ReturnType<typeof createPortalChannelsApi>;
export { BRANDING as PORTAL_BRANDING_PATH, CHANNELS as PORTAL_CHANNELS_PATH };
