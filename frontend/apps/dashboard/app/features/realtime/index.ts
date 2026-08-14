"use client";

// Канали ЗИНДАИ тамоми барнома — alias-и НОМДОР рӯи татбиқи мавҷуда.
//
// *** ЧАРО ИН ФАЙЛ ВУҶУД ДОРАД ***
//
// Татбиқи socket дар `features/crm/shared/hooks/useCrmRealtime.ts` зиндагӣ
// мекунад ва номҳояш бо `crm` сар мешаванд. Ин ном ГУМРОҲКУНАНДА аст ва аз
// рӯзи аввал буд: consumer-и backend
// (`apps/notifications/consumers.py::NotificationConsumer`) ба ДУ гурӯҳи умумӣ
// обуна мешавад — `user.<id>` ва `company.<id>` — ва аз ҳамон ЯК пайваст ҳам
// рӯйдоди инвентар, ҳам огоҳинома ва ҳам ҳодисаи сохтмон меояд. Ҳеҷ чизи он ба
// CRM тааллуқ надорад.
//
// *** ЧАРО НУСХАИ ДУЮМ САХТ МАНЪ АСТ ***
//
// Ҳисоби истифодабарандагон (ref-count) ва худи пайваст дар САТҲИ МОДУЛи
// `useCrmRealtime.ts` мебошанд (`let connection: RealtimeConnection | null`).
// Нусхабардории он файл ба ҷои alias ду анбори мустақил месохт: ду socket, ду
// ticket дар ҳар пайвастшавӣ ва ду маротиба паём ба ҳар handler. Аз ин рӯ ин
// ҷо ҲЕҶ мантиқ нест — танҳо содироти дубора бо номи ҳақиқӣ.
//
// *** ҚАРЗИ ОШКОР ***
//
// Кӯчонидани ФАЙЛ ба `features/realtime/` қадами дурусти оянда аст, вале он
// ҳозир иҷро НАШУД: `features/crm/**` дар ҳамин мавҷ ба агенти дигар тааллуқ
// дорад ва ҳаракат додани файл ҳар import-и он модулро мешикаст. Alias ҳамон
// натиҷаро барои даъваткунандагони НАВ медиҳад ва рӯзи кӯчонидан танҳо ҳамин
// ЯК файл иваз мешавад.

export {
  configureCrmRealtime as configureRealtime,
  useCrmRealtime as useRealtime,
  useCrmRealtimeEvent as useRealtimeEvent,
  type CrmRealtimeConfig as RealtimeConfig,
  type CrmRealtimeEvent as RealtimeEvent,
  type CrmRealtimeHandler as RealtimeHandler,
  type CrmRealtimeStatus as RealtimeStatus,
  // Мустақим аз ФАЙЛ, на аз barrel-и `../crm/shared/hooks`: barrel инчунин
  // `useCrmDictionaries` ва даҳҳо hook-и доменро содир мекунад, ва воридоти он
  // тамоми қабати CRM-ро ба bundle-и қабати УМУМӢ мекашид — яъне ба ҳар
  // саҳифаи барнома.
} from "../crm/shared/hooks/useCrmRealtime";

/**
 * Префикси рӯйдодҳои ОГОҲИНОМА.
 *
 * `NotificationConsumer` лифофаи `{"type": "notification", "data": {…}}`
 * мефиристад ва `parseRealtimeMessage` номи рӯйдодро аз `data.event` мегирад;
 * агар он набошад, номи лифофа истифода мешавад. Аз ин рӯ ҳарду шакл
 * (`notification` ва `notification.created`) бо ҳамин ЯК префикс гирифта
 * мешаванд.
 */
export const REALTIME_NOTIFICATION_PREFIX = "notification";
