// Синну соли deal дар марҳилаи ҷорӣ ва нишони «кӯҳнашуда».
//
// *** ЧАРО ИН ФАЙЛ ЯКТА ФУНКСИЯИ СОФ АСТ ***
// «Чанд рӯз дар марҳила» ФАКТ аст: он аз `stage_entered_at` ҳисоб мешавад ва
// ҳеҷ қоидаи бизнесро дар бар намегирад — маҳз барои ҳамин онро дар frontend
// ҳисоб кардан мумкин аст.
//
// «Кӯҳнашуда» (stale) бошад ҚОИДАИ БИЗНЕС аст: остонаи рӯзҳо дар backend
// муайян мешавад (`filters_leads.DEFAULT_STALE_DAYS` ва танзимоти ширкат) ва
// ҳеҷ endpoint онро ба клиент намедиҳад. Бинобар ин ин ҷо ҳеҷ рақам hardcode
// НАМЕШАВАД. Ду ва танҳо ду сарчашмаи ҳақиқат вуҷуд дорад:
//
//   1. филтри `stale=true` — сервер худаш сатрҳоро интихоб мекунад, яъне ҲАМАИ
//      сатрҳои ҷавоб кӯҳнашудаанд;
//   2. остонаи ОШКОРО, ки худи корбар дар филтри `stale_days` гузоштааст —
//      ин интихоби ӯст, на қоидаи мо.
//
// Дар ҳолати сеюм (филтр хомӯш, остона холӣ) нишона умуман нишон дода
// НАМЕШАВАД — беҳтар аст ки чизе нагӯем, назар ба он ки рақами ихтироъкардаро
// ҳамчун қоидаи ширкат вонамуд кунем.

const DAY_MS = 86_400_000;

/**
 * Чанд рӯзи ПУРРА аз лаҳзаи вуруд ба марҳила гузаштааст.
 *
 * `null` — агар сана набошад (сатри кӯҳна, ки то пайдо шудани ин майдон сохта
 * шудааст) ё сатр сана набошад.
 */
export function stageAgeDays(
  stageEnteredAt: string | null | undefined,
  now: Date | number = Date.now()
): number | null {
  if (stageEnteredAt === null || stageEnteredAt === undefined || stageEnteredAt === "") {
    return null;
  }
  const entered = new Date(stageEnteredAt).getTime();
  if (Number.isNaN(entered)) return null;
  const current = typeof now === "number" ? now : now.getTime();
  const days = Math.floor((current - entered) / DAY_MS);
  return days < 0 ? 0 : days;
}

/** Шартҳое, ки нишони «кӯҳнашуда»-ро иҷозат медиҳанд. */
export interface StaleMarkerInput {
  /** Филтри `stale` фаъол аст — ҳамаи сатрҳои ҷавоб кӯҳнашудаанд. */
  staleFilterActive: boolean;
  /** Остонаи ОШКОРОи корбар аз филтри `stale_days`; `0`/`null` = набуд. */
  staleDays: number | null;
  /** Синну соли сатр аз `stageAgeDays`. */
  ageDays: number | null;
}

/**
 * Оё ба ин сатр нишони «кӯҳнашуда» гузошта шавад?
 *
 * Ҳеҷ остонаи пешфарз надорад — ниг. шарҳи болои файл.
 */
export function isStaleRow({ staleFilterActive, staleDays, ageDays }: StaleMarkerInput): boolean {
  if (staleFilterActive) return true;
  if (staleDays === null || staleDays <= 0) return false;
  if (ageDays === null) return false;
  return ageDays >= staleDays;
}
