"use client";

// Луғатҳои CRM ва реестри enum-ҳо — БЕ ЯГОН enum-и hardcode.
//
// ЧАРО КЭШИ САТҲИ МОДУЛ. Ҳафт дархост лозим аст (панҷ луғат + `meta/enums/` +
// `meta/statuses/`). Ҳар саҳифаи CRM ҳамаи онҳоро мехоҳад: рӯйхати lead номи
// манбаъро мехоҳад, форма — рӯйхати марҳилаҳо, сатри timeline — номи ҳолат.
// Агар ҳар компонент худаш бор мекард, як гузариш ба саҳифаи deal даҳҳо
// дархости якхела мезод. Кэш дар сатҳи модул аст, на дар React-context: он аз
// дарахти компонентҳо вобаста нест ва ҳангоми ҳаракат байни саҳифаҳо гум
// намешавад.
//
// КЭШ БА ШИРКАТ БАСТА АСТ. Луғатҳо tenant-scoped мебошанд; агар калид ширкатро
// ба ҳисоб намегирифт, пас аз иваз кардани ширкат корбар номҳои ширкати
// пешинаро медид. Барои ҳамин калид `companyId` аст.
//
// ҲЕҶ ГОҲ КОДИ ХОМ. Агар матн ёфт нашавад, `label()` матни «номаълум»-и i18n
// бармегардонад — корбар ҳеҷ гоҳ `duplicate_unit_interest` ё `qualified`-и хом
// намебинад.

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiClient } from "@buildhub/api-client";
import { useAuth } from "@buildhub/auth";
import { hasTranslation } from "@buildhub/i18n";
import type {
  ActivityType,
  CrmDictionaryBase,
  CrmEnumItem,
  DealStage,
  LeadSource,
  LostReason,
  Paginated,
  SalesTeam,
} from "@buildhub/types";
import { useLocale } from "../../../../locale";

/** Ҳадди `page_size`-и backend. */
const PAGE_SIZE = 200;
/** Ҳимоя аз ҳалқаи беохир, агар `count` бо `results` мувофиқ набошад. */
const MAX_PAGES = 25;

/** Калидҳои луғатҳои сатрӣ (онҳое, ки ҷадвали худро доранд). */
export const CRM_DICTIONARY_KINDS = [
  "leadSource",
  "dealStage",
  "lostReason",
  "activityType",
  "salesTeam",
] as const;

export type CrmDictionaryKind = (typeof CRM_DICTIONARY_KINDS)[number];

export interface CrmDictionaryData {
  leadSources: LeadSource[];
  dealStages: DealStage[];
  lostReasons: LostReason[];
  activityTypes: ActivityType[];
  salesTeams: SalesTeam[];
  /** `/crm/meta/enums/` — ҳамаи enum-ҳо аз рӯи ном (`LeadStatus`, ...). */
  enums: Record<string, CrmEnumItem[]>;
  /** `/crm/meta/statuses/` — ҳолатҳо аз рӯи домен (`lead`, `reservation`, ...). */
  statuses: Record<string, CrmEnumItem[]>;
}

const EMPTY: CrmDictionaryData = {
  leadSources: [],
  dealStages: [],
  lostReasons: [],
  activityTypes: [],
  salesTeams: [],
  enums: {},
  statuses: {},
};

/** Кэши сатҳи модул: ширкат -> ваъдаи маълумот (як бор дар як сессия). */
const cache = new Map<string, Promise<CrmDictionaryData>>();

/**
 * Кэшро тоза мекунад.
 *
 * Пас аз таҳрири луғат (саҳифаи танзимот) ва дар тестҳо лозим аст. Бе аргумент
 * тамоми кэшро тоза мекунад.
 */
export function clearCrmDictionariesCache(companyId?: string | null): void {
  if (companyId === undefined || companyId === null) cache.clear();
  // Калид акнун `${companyId}:${locale}` аст — ҳамаи забонҳои ҳамон ширкат
  // тоза мешаванд, вагарна пас аз таҳрири луғат забони дигар кӯҳна мемонд.
  else for (const key of [...cache.keys()]) if (key.startsWith(`${companyId}:`)) cache.delete(key);
}

/**
 * Ҳамаи саҳифаҳои як луғатро мегирад.
 *
 * Луғатҳо хурданд, вале «хурд» кафолат нест: агар ширкат 300 манбаи lead созад,
 * саҳифаи дуюм бе ин ҳалқа гум мешуд ва номи баъзе сатрҳо «номаълум» менамуд.
 */
async function fetchAll<T>(
  load: (page: number) => Promise<Paginated<T>>
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const chunk = await load(page);
    rows.push(...chunk.results);
    if (chunk.next === null || chunk.results.length === 0) break;
  }
  return rows;
}

/** Ҳафт дархост ба таври параллел; хатои яке тамоми маҷмӯъро рад мекунад. */
async function loadDictionaries(client: ApiClient, locale: string): Promise<CrmDictionaryData> {
  const api = client.crm.dictionaries;
  const [leadSources, dealStages, lostReasons, activityTypes, salesTeams, enums, statuses] =
    await Promise.all([
      fetchAll<LeadSource>((page) => api.leadSources.list({ page, page_size: PAGE_SIZE })),
      fetchAll<DealStage>((page) => api.dealStages.list({ page, page_size: PAGE_SIZE })),
      fetchAll<LostReason>((page) => api.lostReasons.list({ page, page_size: PAGE_SIZE })),
      fetchAll<ActivityType>((page) => api.activityTypes.list({ page, page_size: PAGE_SIZE })),
      fetchAll<SalesTeam>((page) => api.salesTeams.list({ page, page_size: PAGE_SIZE })),
      api.meta.enums(locale),
      api.meta.statuses(locale),
    ]);

  return {
    leadSources,
    dealStages,
    lostReasons,
    activityTypes,
    salesTeams,
    // `?? {}` — муҳофиз, на эҳтиёткории зиёдатӣ: агар proxy ё gateway бадани
    // нопурра баргардонад, `enums`/`statuses` `undefined` мешаванд ва
    // `resolveCrmLabel` ҳангоми ҳар render бо TypeError меафтад — яъне тамоми
    // саҳифа сафед мешавад. Ҳоло дар чунин ҳолат матни fallback нишон дода
    // мешавад ва барнома кор мекунад.
    enums: enums.enums ?? {},
    statuses: statuses.statuses ?? {},
  };
}

/**
 * Маълумоти кэшшуда ё дархости нав.
 *
 * *** ЧАРО КАЛИДИ КЭШ ЗАБОНРО ДАР БАР МЕГИРАД ***
 *
 * Ярлыкҳои enum-и CRM аз СЕРВЕР меоянд (`/crm/meta/enums/`) ва акнун ба забон
 * вобастаанд. Бо калиди танҳо `companyId` забони БОРИ ЯКУМ то навсозии браузер
 * мемонд: корбар забонро иваз мекард, тамоми интерфейс тарҷума мешуд, вале
 * ҳолати lead, сарчашма ва навъи фаъолият дар забони пешина мемонданд.
 */
function getDictionaries(
  client: ApiClient,
  companyId: string,
  locale: string
): Promise<CrmDictionaryData> {
  const key = `${companyId}:${locale}`;
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const promise = loadDictionaries(client, locale).catch((error: unknown) => {
    // Дархости ноком набояд дар кэш монад, вагарна саҳифа то навсозии браузер
    // ҳеҷ гоҳ луғат намегирифт.
    cache.delete(key);
    throw error;
  });
  cache.set(key, promise);
  return promise;
}

// --- ҷустуҷӯи матн -----------------------------------------------------------

/** Сатрҳои луғати сатрӣ аз рӯи навъ. */
function rowsOf(data: CrmDictionaryData, kind: CrmDictionaryKind): CrmDictionaryBase[] | null {
  switch (kind) {
    case "leadSource":
      return data.leadSources;
    case "dealStage":
      return data.dealStages;
    case "lostReason":
      return data.lostReasons;
    case "activityType":
      return data.activityTypes;
    case "salesTeam":
      // `SalesTeam` майдонҳои `is_global`/`sort_order`/`description` надорад,
      // бинобар ин он `CrmDictionaryBase` НЕСТ — барои ҷустуҷӯи ном шакли
      // мувофиқ сохта мешавад.
      return null;
  }
}

function isDictionaryKind(value: string): value is CrmDictionaryKind {
  return (CRM_DICTIONARY_KINDS as readonly string[]).includes(value);
}

/**
 * Матни намоиш барои ҷуфти «навъ + код».
 *
 * Тартиби ҷустуҷӯ:
 *   1. калиди i18n-и мо (`crm.enum.<навъ>.<код>` ё `crm.status.<навъ>.<код>`) —
 *      он ҳамеша ба забони корбар аст;
 *   2. номи сатри луғат (матни озоди ШИРКАТ — онро тарҷума кардан мумкин нест
 *      ва набояд);
 *   3. `label`-и `/crm/meta/enums/` ё `/crm/meta/statuses/`;
 *   4. матни «номаълум».
 *
 * Функсия СОФ аст — бе React, бинобар ин дар тест бе render санҷида мешавад.
 */
export function resolveCrmLabel(
  data: CrmDictionaryData,
  kind: string,
  code: string,
  translateKey: (key: string) => string,
  hasKey: (key: string) => boolean
): string {
  if (code === "") return translateKey(unknownKey(hasKey));

  const i18nKey = [`crm.enum.${kind}.${code}`, `crm.status.${kind}.${code}`].find(hasKey);
  if (i18nKey !== undefined) return translateKey(i18nKey);

  if (isDictionaryKind(kind)) {
    if (kind === "salesTeam") {
      const team = data.salesTeams.find((row) => row.code === code || row.id === code);
      if (team !== undefined && team.name !== "") return team.name;
    } else {
      const rows = rowsOf(data, kind);
      const row = rows?.find((item) => item.code === code || item.id === code);
      if (row !== undefined && row.name !== "") return row.name;
    }
  }

  const fromEnum = data.enums[kind]?.find((item) => item.value === code);
  if (fromEnum !== undefined && fromEnum.label !== "") return fromEnum.label;

  const fromStatus = data.statuses[kind]?.find((item) => item.value === code);
  if (fromStatus !== undefined && fromStatus.label !== "") return fromStatus.label;

  return translateKey(unknownKey(hasKey));
}

/**
 * Калиди «номаълум».
 *
 * Ҳоло дар пакети i18n танҳо `crm.common.unknown` вуҷуд дорад ва маҳз ҳамон
 * истифода мешавад. `crm.dictionaries.unknown` калиди ИХТИЁРИИ мушаххастар аст:
 * агар рӯзе домени луғатҳо матни худро хоҳад, кофист онро ба пакет илова кунанд
 * — код бе тағйир худаш ба он мегузарад. Ҳарду калид дар ҳар се забон
 * ҳамоҳанганд, бинобар ин ҳеҷ роҳ коди хомро ба корбар намерасонад.
 */
function unknownKey(hasKey: (key: string) => boolean): string {
  return hasKey("crm.dictionaries.unknown") ? "crm.dictionaries.unknown" : "crm.common.unknown";
}

/** Қиматҳои интихобшаванда барои `<select>`; танҳо сатрҳои ФАЪОЛ. */
export function resolveCrmOptions(
  data: CrmDictionaryData,
  kind: string,
  translateKey: (key: string) => string,
  hasKey: (key: string) => boolean
): CrmEnumItem[] {
  if (isDictionaryKind(kind)) {
    if (kind === "salesTeam") {
      return data.salesTeams
        .filter((row) => row.is_active)
        .map((row) => ({ value: row.code, label: row.name }));
    }
    const rows = rowsOf(data, kind) ?? [];
    return rows
      .filter((row) => row.is_active)
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((row) => ({ value: row.code, label: row.name }));
  }

  const source = data.enums[kind] ?? data.statuses[kind] ?? [];
  return source.map((item) => ({
    value: item.value,
    label: resolveCrmLabel(data, kind, item.value, translateKey, hasKey),
  }));
}

// --- hook --------------------------------------------------------------------

export interface CrmDictionariesState {
  data: CrmDictionaryData;
  loading: boolean;
  error: unknown;
  /** Оё маълумот боркунда шуд (форма то ин лаҳза набояд `<select>` фиристад). */
  ready: boolean;
  /** Код -> матни намоиш. Ҳеҷ гоҳ коди хом бармегардонад. */
  label: (kind: string, code: string) => string;
  /** Рӯйхати қиматҳои интихобшаванда барои `<select>`. */
  options: (kind: string) => CrmEnumItem[];
  /** Кэшро тоза карда, аз нав мегирад (пас аз таҳрири луғат). */
  reload: () => void;
}

export function useCrmDictionaries(): CrmDictionariesState {
  const { client, companyId } = useAuth();
  const { locale, t } = useLocale();

  const [data, setData] = useState<CrmDictionaryData>(EMPTY);
  const [error, setError] = useState<unknown>(null);
  const [ready, setReady] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (companyId === null || companyId === "") {
      setData(EMPTY);
      setReady(false);
      return;
    }

    let alive = true;
    setError(null);
    getDictionaries(client, companyId, locale).then(
      (loaded) => {
        if (!alive) return;
        setData(loaded);
        setReady(true);
      },
      (raised: unknown) => {
        if (!alive) return;
        // Луғат набуд — саҳифа бояд кор кунад, вале ном ба ҷои матн «номаълум»
        // мешавад. Ин ҳолати муқаррарии деградатсия аст, на садди роҳ.
        setError(raised);
        setReady(false);
      }
    );
    return () => {
      alive = false;
    };
  }, [client, companyId, locale, reloadToken]);

  const hasKey = useCallback((key: string) => hasTranslation(locale, key), [locale]);

  const label = useCallback(
    (kind: string, code: string) => resolveCrmLabel(data, kind, code, t, hasKey),
    [data, hasKey, t]
  );

  const options = useCallback(
    (kind: string) => resolveCrmOptions(data, kind, t, hasKey),
    [data, hasKey, t]
  );

  const reload = useCallback(() => {
    clearCrmDictionariesCache(companyId);
    setReady(false);
    setReloadToken((token) => token + 1);
  }, [companyId]);

  return useMemo(
    () => ({
      data,
      loading: !ready && error === null && companyId !== null && companyId !== "",
      error,
      ready,
      label,
      options,
      reload,
    }),
    [companyId, data, error, label, options, ready, reload]
  );
}
