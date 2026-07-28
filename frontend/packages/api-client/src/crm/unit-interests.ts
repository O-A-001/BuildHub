// API-и ТАВАҶҶУҲ БА ОБЪЕКТ (`UnitInterest`).
//
// Роҳҳо: `/crm/unit-interests/` + `{id}/`, `allowed-actions`, `history`,
// `make-primary`, `reject`, `restore`.
//
// СЕ ЧИЗЕ, ки ин файлро аз домени оддии CRUD фарқ мекунад:
//
// 1. **`del` НЕСТ.** Backend `DELETE`-ро дар сатҳи транспорт мебандад
//    (`http_method_names`) — таваҷҷуҳ ҳазф намешавад, балки `reject` мегирад.
//    Метод-и `remove` ин ҷо ҳам вуҷуд надорад, то ҳеҷ саҳифа онро «аз рӯи
//    одат» даъват накунад ва 405 нагирад.
//
// 2. **`create` `expected_version` НАМЕГИРАД.** Сатр ҳанӯз вуҷуд надорад;
//    ҳимояи рақобат аз қулфи сатри `Unit` ва unique constraint меояд. Ҳамаи
//    амалҳои ДИГАР бошанд онро ҲАТМАН талаб мекунанд.
//
// 3. **Ҷавоби `create` ду шакл дошта метавонад.** View баданро ҳамвор
//    бармегардонад (`UnitInterest` + `warnings`), вале `openapi.yaml` шакли
//    печондашударо (`{unit_interest, warnings}`) эълон мекунад. Ин
//    номувофиқатии воқеии backend аст, бинобар ин `normalizeCreated` ҳарду
//    шаклро ба як натиҷа меорад — ислоҳи backend ҳеҷ чизро дар frontend
//    намешиканад.

import type {
  CrmMakePrimaryBody,
  CrmRejectInterestBody,
  CrmRestoreInterestBody,
  CrmUnitInterest,
  CrmUnitInterestAllowedActions,
  CrmUnitInterestCreateBody,
  CrmUnitInterestCreated,
  CrmUnitInterestFilters,
  CrmUnitInterestHistoryEntry,
  CrmUnitInterestHistoryFilters,
  CrmUnitInterestListItem,
  CrmUnitInterestUpdateBody,
  CrmUnitInterestWarning,
  Paginated,
  UUID,
} from "@buildhub/types";
import type { CrmHttp } from "./http";

const INTERESTS = "/crm/unit-interests/";

/** Оё ин объекти оддии (ғайримассив, ғайри-`null`) JSON аст? */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Танҳо унсурҳои шакли `{code, status, message}` — боқимонда партофта мешавад. */
function toWarnings(value: unknown): CrmUnitInterestWarning[] {
  if (!Array.isArray(value)) return [];
  const warnings: CrmUnitInterestWarning[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const { code, status, message } = item;
    if (typeof code !== "string" || typeof status !== "string" || typeof message !== "string") {
      continue;
    }
    warnings.push({ code, status, message });
  }
  return warnings;
}

/**
 * Ҷавоби `POST`-ро ба ЯК шакл меорад: сатр + `warnings`.
 *
 * Функсия содир мешавад, то тест ҳарду шакли қарордодро бе шабака санҷида
 * тавонад. Агар бадан ба ҳеҷ шакл мувофиқ набошад (masalan proxy онро вайрон
 * кунад), `Error`-и возеҳ партофта мешавад — вагарна саҳифа сатри «холӣ»-и
 * бе `id` мегирифт ва хато танҳо дар амали навбатӣ маълум мешуд.
 */
export function normalizeCreated(raw: unknown): CrmUnitInterestCreated {
  if (!isRecord(raw)) {
    throw new Error("Ҷавоби сохтани таваҷҷуҳ объект нест.");
  }

  // Шакли ҳуҷҷатшуда: `{unit_interest, warnings}`.
  const wrapped = raw.unit_interest;
  if (isRecord(wrapped)) {
    return {
      ...(wrapped as unknown as CrmUnitInterest),
      warnings: toWarnings(raw.warnings),
    };
  }

  // Шакли воқеии view: майдонҳои сатр + `warnings` дар ҳамон сатҳ.
  if (typeof raw.id !== "string") {
    throw new Error("Ҷавоби сохтани таваҷҷуҳ на `unit_interest` ва на `id` дорад.");
  }
  const { warnings: _warnings, ...row } = raw;
  return {
    ...(row as unknown as CrmUnitInterest),
    warnings: toWarnings(raw.warnings),
  };
}

export function createUnitInterestsApi(http: CrmHttp) {
  return {
    list(params?: CrmUnitInterestFilters): Promise<Paginated<CrmUnitInterestListItem>> {
      return http.getList<CrmUnitInterestListItem>(INTERESTS, { ...params });
    },

    get(id: UUID): Promise<CrmUnitInterest> {
      return http.get<CrmUnitInterest>(`${INTERESTS}${id}/`);
    },

    /**
     * Таваҷҷуҳи нав — snapshot-и нарх/объект маҳз дар ҳамин лаҳза сабт мешавад.
     *
     * Ҷавоб `warnings` дорад: сиёсати ҳолати объект баъзе ҳолатҳоро иҷозат
     * медиҳад, вале агент бояд бидонад, ки интихоб кафолати дастрасӣ надорад.
     * Рӯйхати холии `warnings` маънои «ҳеҷ эрод нест»-ро дорад.
     */
    async create(body: CrmUnitInterestCreateBody): Promise<CrmUnitInterestCreated> {
      return normalizeCreated(await http.post<unknown>(INTERESTS, body));
    },

    /** Танҳо `interest_level`/`note`/`quoted_price`/`source`. `PUT` вуҷуд надорад. */
    update(id: UUID, body: CrmUnitInterestUpdateBody): Promise<CrmUnitInterest> {
      return http.patch<CrmUnitInterest>(`${INTERESTS}${id}/`, body);
    },

    /** Объекти асосии deal — примариҳои кӯҳна атомӣ хомӯш мешаванд. */
    makePrimary(id: UUID, body: CrmMakePrimaryBody): Promise<CrmUnitInterest> {
      return http.post<CrmUnitInterest>(`${INTERESTS}${id}/make-primary/`, body);
    },

    /** Рад (soft) — сабаб ҲАТМист, вагарна 400 бо майдони `reason`. */
    reject(id: UUID, body: CrmRejectInterestBody): Promise<CrmUnitInterest> {
      return http.post<CrmUnitInterest>(`${INTERESTS}${id}/reject/`, body);
    },

    /** Барқарорсозӣ; `is_primary` БАРНАМЕГАРДАД — онро алоҳида гузоштан лозим аст. */
    restore(id: UUID, body: CrmRestoreInterestBody): Promise<CrmUnitInterest> {
      return http.post<CrmUnitInterest>(`${INTERESTS}${id}/restore/`, body);
    },

    /** Амалҳои имконпазир — frontend бояд МАҲЗ ҳаминро истифода барад. */
    allowedActions(id: UUID): Promise<CrmUnitInterestAllowedActions> {
      return http.get<CrmUnitInterestAllowedActions>(`${INTERESTS}${id}/allowed-actions/`);
    },

    /** Таърихи append-only-и тағйирот (саҳифабандишуда, аз нав ба кӯҳна). */
    history(
      id: UUID,
      params?: CrmUnitInterestHistoryFilters
    ): Promise<Paginated<CrmUnitInterestHistoryEntry>> {
      return http.getList<CrmUnitInterestHistoryEntry>(`${INTERESTS}${id}/history/`, {
        ...params,
      });
    },
  };
}

export type UnitInterestsApi = ReturnType<typeof createUnitInterestsApi>;
