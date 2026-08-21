// Реестри fallback-и каналҳои огоҳинома (Phase 14).
//
// *** ЧИ АЗ ИН ФАЙЛ БАРДОШТА ШУД ВА ЧАРО ***
//
// Ин ҷо санҷиши ҚОБИЛИЯТИ сарҳад буд: `NotificationViewSet` он вақт на
// `filterset_fields` дошт, на `search_fields`, ва DRF параметри ношиносро
// ХОМӮШОНА мепартофт — яъне `?status=unread` ҳамон рӯйхати ПУРРАро бо
// `count`-и ҳамаи огоҳиномаҳо бармегардонд ва зангӯла ба корбар дурӯғ мегуфт.
// Барои ҳамин мизоҷ бо қимати `__buildhub_probe__` як дархости санҷишӣ мезад.
//
// Сарҳад аз он вақт `filterset_class = NotificationFilterSet` гирифт ва
// `?status=`/`?type=`-ро ВОҚЕАН мехонад; қарордод бо тести backend баста аст
// (`tests/test_notifications_api.py`: 2 нохонда аз 5 сатр -> `count == 2`).
// Санҷиш бошад монда буд ва ҳар кушодани саҳифа як дархости зиёдатӣ мезад,
// ки ҲАМЕША `400` бармегашт ва дар console-и браузер ҳамчун хато менишаст
// (чени §20). Дар аппи МАЙДОНӢ боркунии рӯйхат ба ҷавоби ҳамон санҷиш банд
// буд — round-trip-и пайдарпайи зиёдатӣ дар шабакаи суст.

import type {
  NotificationChannel,
  NotificationChannelRegistry,
} from "@buildhub/types";
import {
  NOTIFICATION_CHANNEL_CODES,
  notificationChannelLabelKey,
} from "@buildhub/types";

/**
 * Ҳолати эҳтиётии реестр, вақте `GET /notifications/channels/` дастрас нест.
 *
 * *** ЧАРО МАҲЗ ҲАМИН ҚИМАТҲО ***
 *
 * `in_app` ягона канале аст, ки ба ҳеҷ provider-и берунӣ вобаста НЕСТ: сатри
 * `Notification` дар ҳамон базае навишта мешавад, ки дархостро хизмат мекунад,
 * ва саҳифаи `/notifications` худаш далели кор кардани он аст. Эълони он
 * ҳамчун дастрас ваъда нест, балки тавсифи ҳамон чизест, ки корбар дар экран
 * мебинад.
 *
 * `email` ва `sms` бошанд ба `EMAIL_BACKEND`/`SMS_ADAPTER`-и муҳит вобастаанд ва
 * мизоҷ онҳоро дида НАМЕТАВОНАД. Ҳар қимате ҷуз «нодастрас» тахмин мебуд — ва
 * тахмини хушбинона маҳз ҳамон чекбокси ваъдадиҳандаест, ки харидорро дар
 * портал фиреб медод. Аз ин рӯ fallback БАСТА аст (fail-closed) ва UI сабабро
 * ошкоро менависад.
 */
export const FALLBACK_CHANNELS: readonly NotificationChannel[] =
  NOTIFICATION_CHANNEL_CODES.map((code) => ({
    code,
    name_key: notificationChannelLabelKey(code),
    is_available: code === "in_app",
    is_demo: code !== "in_app",
    provider_hint: code === "in_app" ? "database+websocket" : "",
  }));

/** Реестри fallback ҳамчун натиҷаи пурра — ҳамеша `resolved: false`. */
export function fallbackChannelRegistry(): NotificationChannelRegistry {
  return { channels: FALLBACK_CHANNELS, resolved: false };
}

/**
 * Ҷавоби хоми сервер -> реестри тасдиқшуда.
 *
 * Ҷавоби НОДУРУСТ (на массив, сатри бе `code`) ба fallback меафтад: реестри
 * нимкора бадтар аз набудани он аст — он як каналро «дастрас» эълон мекунад ва
 * дигареро умуман гум мекунад.
 */
export function readChannelRegistry(
  payload: unknown,
): NotificationChannelRegistry {
  if (!Array.isArray(payload) || payload.length === 0)
    return fallbackChannelRegistry();

  const channels: NotificationChannel[] = [];
  for (const entry of payload) {
    if (typeof entry !== "object" || entry === null)
      return fallbackChannelRegistry();
    const row = entry as Record<string, unknown>;
    if (typeof row.code !== "string" || row.code === "")
      return fallbackChannelRegistry();
    channels.push({
      code: row.code,
      name_key:
        typeof row.name_key === "string" && row.name_key !== ""
          ? row.name_key
          : notificationChannelLabelKey(row.code),
      is_available: row.is_available === true,
      is_demo: row.is_demo === true,
      provider_hint:
        typeof row.provider_hint === "string" ? row.provider_hint : "",
    });
  }
  return { channels, resolved: true };
}
