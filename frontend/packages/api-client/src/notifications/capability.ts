// Санҷиши ҚОБИЛИЯТИ сарҳад ва реестри fallback-и каналҳо (Phase 14).
//
// *** МАСЪАЛАИ ВОҚЕӢ, КИ ИН ФАЙЛ МЕБАНДАД ***
//
// `NotificationViewSet` (`backend/apps/notifications/views.py`) на
// `filterset_fields` дорад, на `search_fields`. DRF параметри НОШИНОСи query-ро
// хомӯшона партофта мефиристад — яъне:
//
//   GET /api/v1/notifications/?status=unread
//
// ҳамон рӯйхати ПУРРАро бо `count`-и ҲАМАИ огоҳиномаҳо бармегардонад. Агар
// зангӯла ин рақамро мегирифт, он «12» менавишт, дар ҳоле ки нохонда 2-то буд —
// ва корбар рӯйхатро мекушод, ҳама чизро хонда мебаромад ва рақам ҳамоно «12»
// мемонд. Ин маҳз ҳамон дурӯғи хомӯшест, ки ин мавҷ мебандад.
//
// *** ЧАРО САНҶИШ БО ҚИМАТИ САНҶИШӢ, НА БО ТАҲЛИЛИ ҶАВОБ ***
//
// Варианти «филтрро фирист ва бубин, оё ҳамаи сатрҳо ба он рост меоянд»
// НОДУРУСТ аст: агар ҳамаи сатрҳои саҳифаи аввал воқеан нохонда бошанд, санҷиш
// «дастгирӣ мешавад» мегӯяд, дар ҳоле ки `count` ҳамоно ҳамаи 200 сатрро
// мешуморад. Қимати `NOTIFICATION_FILTER_PROBE_VALUE` ба ҳеҷ ҳолати воқеӣ рост
// намеояд, бинобар ин ҷавоб ЯКҚИМАТА аст:
//
//   * `count === 0` ё хатои 400/422 -> сарҳад филтрро МЕХОНАД;
//   * `count > 0`                    -> сарҳад филтрро НАДИДА мегирад.
//
// Ҳолати «умуман ҳеҷ огоҳинома нест» низ `count === 0` медиҳад ва «дастгирӣ
// мешавад» хонда мешавад — вале он безарар аст: бо сифр огоҳинома шумораи
// нохонда ҳам сифр аст, аз кадом роҳе ки ҳисоб шавад.

import type {
  NotificationChannel,
  NotificationChannelRegistry,
  NotificationFilterCapability,
  Paginated,
} from "@buildhub/types";
import {
  NOTIFICATION_CHANNEL_CODES,
  NOTIFICATION_FILTER_PROBE_VALUE,
  notificationChannelLabelKey,
} from "@buildhub/types";
import { ApiClientError } from "../index";

/**
 * Ҷавоби санҷиш ба қобилият.
 *
 * ФУНКСИЯИ СОФ — тести қарордод онро бе шабака даъват мекунад.
 */
export function readProbe(page: Pick<Paginated<unknown>, "count">): NotificationFilterCapability {
  return page.count === 0 ? "supported" : "unsupported";
}

/**
 * Хатои санҷиш -> қобилият.
 *
 * `400`/`422` ҷавоби МУСБАТанд: django-filter қимати нодурусти `ChoiceFilter`-ро
 * маҳз бо 400 рад мекунад, яъне филтр ВОҚЕАН хонда шуд. Ҳар хатои дигар
 * (403, 500, шабака) ҳеҷ чиз намегӯяд ва ба `"unknown"` меафтад — UI дар он
 * ҳолат ҳеҷ ваъда намедиҳад.
 */
export function readProbeError(error: unknown): NotificationFilterCapability {
  if (error instanceof ApiClientError && (error.status === 400 || error.status === 422)) {
    return "supported";
  }
  return "unknown";
}

/** Параметрҳои дархости санҷишӣ — ЯК сатр кифоя аст. */
export function probeParams(): { status: string; page: number; page_size: number } {
  return { status: NOTIFICATION_FILTER_PROBE_VALUE, page: 1, page_size: 1 };
}

// =============================================================================
// Реестри fallback-и каналҳо
// =============================================================================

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
export const FALLBACK_CHANNELS: readonly NotificationChannel[] = NOTIFICATION_CHANNEL_CODES.map(
  (code) => ({
    code,
    name_key: notificationChannelLabelKey(code),
    is_available: code === "in_app",
    is_demo: code !== "in_app",
    provider_hint: code === "in_app" ? "database+websocket" : "",
  })
);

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
export function readChannelRegistry(payload: unknown): NotificationChannelRegistry {
  if (!Array.isArray(payload) || payload.length === 0) return fallbackChannelRegistry();

  const channels: NotificationChannel[] = [];
  for (const entry of payload) {
    if (typeof entry !== "object" || entry === null) return fallbackChannelRegistry();
    const row = entry as Record<string, unknown>;
    if (typeof row.code !== "string" || row.code === "") return fallbackChannelRegistry();
    channels.push({
      code: row.code,
      name_key:
        typeof row.name_key === "string" && row.name_key !== ""
          ? row.name_key
          : notificationChannelLabelKey(row.code),
      is_available: row.is_available === true,
      is_demo: row.is_demo === true,
      provider_hint: typeof row.provider_hint === "string" ? row.provider_hint : "",
    });
  }
  return { channels, resolved: true };
}
