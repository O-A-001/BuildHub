"use client";

// Навбати ОФЛАЙНИ амалҳо — ҳастаи мавҷи W2-A.
//
// =============================================================================
// *** ЧАРО ИН ФАЙЛ УМУМАН ВУҶУД ДОРАД ***
// =============================================================================
//
// Дар объект шабака нест ё ноустувор аст. Прораб банди рӯйхати санҷишро мезанад,
// фоизи иҷроро мегузорад, эзоҳ менависад — ва дархост меафтад. Бе навбат ин кор
// НЕСТ мешавад ва корбар аз он бехабар мемонад: экран «сабт шуд» гуфта, сатри
// сервер бетағйир мемонад.
//
// Панҷ қоидаи `features/construction/work/draft.ts` ин ҷо ҲАМОН тавр амал
// мекунанд ва ҳар яке дар ҷои худ такрор шудааст:
//   1. навбат серверро ХОМӮШОНА иваз намекунад — конфликт ба корбар нишон дода
//      мешавад (§ «Конфликт»);
//   2. ҳар сабт ба ВЕРСИЯи сатр баста аст (`expectedVersion`);
//   3. калиди устувор (`OUTBOX_STORAGE_KEY` + `client_operation_id`);
//   4. ҳар хатои `localStorage` фурӯ бурда мешавад (реҷаи private-и Safari);
//   5. TTL ва ҳадди андоза — навбати абадӣ хотираро мехӯрад.
//
// =============================================================================
// *** ҚАРОРИ НИГОҲДОРӢ: МЕТАДАННА ДАР `localStorage`, BLOB УМУМАН НЕ ***
// =============================================================================
//
// Дар лоиҳа `IndexedDB` ҳеҷ ҷо истифода намешавад ва ин мавҷ онро ҷорӣ
// НАМЕКУНАД. Сабаб на «вақт нарасид», балки ҳисоби зерин аст:
//
//   * `localStorage` барои тамоми origin ~5 MB медиҳад. Як акси телефон
//     3–5 MB аст ва дар JSON ҳатман base64 мешавад (+33%). Яъне ЯК акс на танҳо
//     худаш ҷой намегирад — вай МЕТАДАННАИ НАВБАТРО низ мекушт: `setItem`
//     `QuotaExceededError` мепартояд ва навбати эзоҳу фоизҳо нонавишта мемонад.
//     Ин бадтарин натиҷаи имконпазир аст: корбар фикр мекунад ҳама чиз дар
//     навбат аст, вале навбат холист.
//   * `IndexedDB` blob-ро мегирад, вале масъаларо ҲАЛ НАМЕКУНАД. Боркунӣ
//     сеқадама аст (`POST attachments/` -> `PUT` presigned -> `POST complete/`)
//     ва URL-и presigned мӯҳлати кӯтоҳ дорад (`upload.expires_in`). Аксе, ки
//     як шаб дар навбат хобид, бо URL-и кӯҳна БЕКОР аст — қадами якум бояд
//     ҳангоми фиристодан аз нав иҷро шавад. Ба ин ҷудо кардани қадами 1 аз
//     қадами 2 дар худи навбат, идораи сатри `pending`-и ятим дар сервер ва
//     ҳисоби квотаи IDB (Safari баъд аз 7 рӯзи бе истифода онро ТОЗА мекунад)
//     лозим аст. Ин мавҷи ҷудост, на банди ин мавҷ.
//
// ҚАРОР: навбат ТАНҲО метаданнаи амалро нигоҳ медорад. Акс дар офлайн УМУМАН
// қабул намешавад — `media.tsx` хатои фаҳмо медиҳад ва корбар онро баъди
// бозгашти шабака мефиристад. «Акси офлайн кор мекунад» дар ин мавҷ ЭЪЛОН
// НАМЕШАВАД, зеро он кор намекунад.
//
// =============================================================================
// *** ҚАРЗИ ОШКОР: САРЛАВҲАИ `Idempotency-Key` ***
// =============================================================================
//
// Backend омода аст: дар `views_task.py` ҳар навишт бо `@_idempotent_write`
// (яъне `@idempotent("construction_task_mutate", required=False)`) пӯшида
// шудааст — ба истиснои ошкори `followers`/`unfollow`, ки дедупликатсияи худро
// дар қабати service доранд. Docstring-и он маҳз «навбати офлайни телефон»-ро
// номбар мекунад.
//
// ТАЪРИХ: то аудити Phase 18 ин ҷо навишта буд, ки декоратор ҲАМАИ mutation-ҳоро
// мепӯшонад. Ин дурӯғ буд — 4 аз 10. Ду роҳи маҳз ҳамин навбат кушода буданд:
// `comments` (POST) сатри такрорӣ месохт, ва `partial_update` ба такрори худи
// ҳамон дархост 409 `stale_version` медод. Даъвои «ҳама» ҳеҷ гейт надошт;
// акнун `__tests__/outbox.test.tsx` § «қарордоди сарлавҳа» онро месанҷад.
//
// Калид АКНУН то худи сервер мерасад (Phase 18): `createFieldTaskSenders`
// `entry.id`-ро ҳамчун `Idempotency-Key` медиҳад ва методҳои
// `client.construction.tasks` онро мегузаронанд.
//
// То ин ислоҳ ҳимоя ТАНҲО маҳаллӣ буд ва як тиреза кушода мемонд: агар tab маҳз
// ҳангоми дархост баста шавад, сабт ҳамчун `syncing` дар диск мемонад ва
// ҳангоми хониши навбатӣ ба `queued` бармегардад — яъне ҳамон амал ДУ БОР
// мерафт. Танҳо калиди СЕРВЕР инро баста метавонад.

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { ApiClientError, type ApiClient } from "@buildhub/api-client";
import type { ConstructionTaskStatus } from "@buildhub/types";

import { isOnlineNow } from "./serviceWorker";

// =============================================================================
// 1. Амалҳо ва дарвозаи офлайн
// =============================================================================

/**
 * Ҳамаи амалҳое, ки навбат мешиносад.
 *
 * Рӯйхат ОШКОР аст, на сатри озод: амали ношинос ҳеҷ фиристанда надорад ва то
 * абад дар навбат мемонд — хомӯшона, бе ягон хабар ба корбар.
 */
export const OUTBOX_ACTIONS = [
  "task.comment",
  "task.checklistComplete",
  "task.progress",
  "task.transition",
] as const;

export type OutboxAction = (typeof OUTBOX_ACTIONS)[number];

/**
 * Амалҳое, ки БЕ пайваст ба навбат гирифта мешаванд.
 *
 * *** ЧАРО ГУЗАРИШИ ҲОЛАТ ДАР ИН РӮЙХАТ НЕСТ ***
 * Талаби §15.14: тасдиқ, гузариши бебозгашт, ислоҳи молиявӣ ва тағйири иҷозат
 * дар офлайн МАНЪанд. Гузариши вазифа маҳз ба ҳамон гурӯҳ мерасад: `completed`,
 * `verified` ва `cancelled` роҳи бозгашти оддӣ надоранд ва аксаран иҷозати
 * ҷудогона талаб мекунанд.
 *
 * Роҳи «танҳо гузаришҳои бебозгаштро манъ кунем» рад шуд ва ин қасдан аст: барои
 * фарқ кардани онҳо frontend бояд медонист, кадом ҳолат хотимавист — яъне
 * матритсаро дар мизоҷ такрор мекард. Ин қоидаи қатъии лоиҳаро мешикаст
 * (`allowed_transitions` манбаи ЯГОНА аст). Дарвозаи дағал, вале ростқавлона
 * интихоб шуд: ҳеҷ гузариш дар офлайн ба навбат намеравад.
 *
 * Он чи мемонад, кори ҲАРРӮЗАИ бригадир аст ва ҳамааш баргарданда: эзоҳ (танҳо
 * илова мешавад), банди рӯйхати санҷиш ва фоизи иҷро.
 */
export const OFFLINE_SAFE_ACTIONS: readonly OutboxAction[] = [
  "task.comment",
  "task.checklistComplete",
  "task.progress",
];

export function isOfflineSafeAction(action: OutboxAction): boolean {
  return OFFLINE_SAFE_ACTIONS.includes(action);
}

/**
 * Амали хатарнок дар офлайн дархост шуд.
 *
 * Синфи ҶУДО, на `Error`-и оддӣ: экран бояд ин ҳолатро аз хатои шабака фарқ
 * кунад. «Такрор кунед» ин ҷо маслиҳати нодуруст аст — амал бе пайваст ҳеҷ гоҳ
 * иҷро намешавад ва корбар бояд инро бидонад, на такрор занад.
 */
export class OfflineActionBlockedError extends Error {
  readonly action: OutboxAction;

  constructor(action: OutboxAction) {
    super(`action "${action}" is not allowed while offline`);
    this.name = "OfflineActionBlockedError";
    this.action = action;
  }
}

/** Навбат пур аст — сабти нав ҷой надорад. */
export class OutboxFullError extends Error {
  constructor(limit: number) {
    super(`field outbox is full (limit ${limit})`);
    this.name = "OutboxFullError";
  }
}

// =============================================================================
// 2. Доимиҳо
// =============================================================================

/** Калиди `localStorage`. Версия дар ном аст — схемаи кӯҳна хомӯшона партофта мешавад. */
export const OUTBOX_STORAGE_KEY = "bh.field.outbox.v1";

/** Версияи СХЕМАи сабт (ҳамон нақшаи `DRAFT_SCHEMA_VERSION`). */
export const OUTBOX_SCHEMA_VERSION = 1;

/**
 * Мӯҳлати нигоҳдорӣ — 3 рӯз.
 *
 * Кӯтоҳтар аз TTL-и draft (7 рӯз) ва ин қасдан аст: draft МАТНи нотамоми
 * корбар аст, навбат бошад — амали иҷронашуда. Амале, ки се рӯз нафиристода
 * монд, ба ҳолати кӯҳнаи сатр тааллуқ дорад ва фиристодани он аз фоида бештар
 * зарар меовард.
 */
export const OUTBOX_TTL_MS = 3 * 24 * 60 * 60 * 1000;

/** Сабти муваффақ чанд вақт барои НАМОИШ мемонад, баъд тоза мешавад. */
export const OUTBOX_SYNCED_KEEP_MS = 10 * 60 * 1000;

/**
 * Ҳадди сабтҳо.
 *
 * Рақам аз ҳисоби квота меояд: як сабт бо эзоҳи миёна ≈600 байт аст, 60 сабт
 * ≈36 KB — ин дар ҳар браузер бехатар ҷой мегирад ва ҳамзамон аз кори як рӯзи
 * бригадир зиёдтар аст.
 */
export const OUTBOX_MAX_ENTRIES = 60;

/** Пас аз чанд кӯшиши НОМУВАФФАҚ сабт ба `failed` мегузарад. */
export const OUTBOX_MAX_ATTEMPTS = 5;

/** Таъхири аввалини такрор. */
export const OUTBOX_BACKOFF_BASE_MS = 4_000;

/** Ҳадди болоии таъхир — 5 дақиқа. */
export const OUTBOX_BACKOFF_MAX_MS = 5 * 60 * 1000;

/**
 * Таъхири такрор — экспоненсиалӣ, бе ҷитер.
 *
 * Ҷитер ин ҷо ҚАСДАН нест: он барои пароканда кардани ҲАЗОР мизоҷ лозим аст, ки
 * якбора ба сервер мезананд. Ин ҷо як телефони як корбар аст ва натиҷаи ягонаи
 * ҷитер — тести ноустувор мебуд.
 */
export function outboxBackoffMs(attempts: number): number {
  const safe = Math.max(1, attempts);
  return Math.min(OUTBOX_BACKOFF_MAX_MS, OUTBOX_BACKOFF_BASE_MS * 2 ** (safe - 1));
}

// =============================================================================
// 3. Шакли сабт
// =============================================================================

/**
 * Ҳолати сабт.
 *
 * `conflict` аз `failed` ҶУДОст ва ин фарқи муҳимтарини модул аст: `failed`
 * маънои «сервер рад кард»-ро дорад ва такрор бемаъно аст, `conflict` бошад —
 * «сатрро каси дигар тағйир дод», ва ин ҷо ТАНҲО корбар қарор гирифта
 * метавонад. Ҳеҷ рамзи худкор ин ду ҳолатро як хел коркард намекунад.
 */
export type OutboxStatus = "queued" | "syncing" | "synced" | "failed" | "conflict";

export interface OutboxError {
  code: string;
  message: string;
  status: number | null;
  requestId: string | null;
}

export interface OutboxEntry {
  /**
   * `client_operation_id` — UUID-и МИЗОҶ.
   *
   * Ҳамзамон се вазифа дорад: калиди сабт дар навбат, калиди идемпотентии
   * дархост (`Idempotency-Key`) ва калиди React. Сеяш ЯК қимат аст ва ин
   * қасдан: ду калиди мувозӣ рӯзе аз ҳам ҷудо мешуданд.
   */
  id: string;
  action: OutboxAction;
  /** Сатри ҳадаф (id-и вазифа). */
  resourceId: string;
  /**
   * `expected_version`-и КЭШШУДА — версияи сатр дар лаҳзаи амал.
   *
   * `null` танҳо барои амалҳое, ки версия талаб намекунанд (эзоҳ). Барои ҳама
   * дигар `null` хатои барномасозист ва фиристанда онро ошкоро рад мекунад.
   */
  expectedVersion: number | null;
  payload: Record<string, unknown>;
  /** Матни кӯтоҳи ҲАДАФ барои рӯйхат («Девори блоки Б»). */
  label: string;
  status: OutboxStatus;
  attempts: number;
  createdAt: number;
  updatedAt: number;
  /** То ин лаҳза сабт даст нарасонда мешавад (backoff). */
  nextAttemptAt: number;
  error: OutboxError | null;
}

interface StoredOutbox {
  schema: number;
  entries: OutboxEntry[];
}

// =============================================================================
// 4. Нигоҳдорӣ
// =============================================================================

function storage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** UUID-и мизоҷ. `crypto.randomUUID` дар jsdom ва браузери кӯҳна нест. */
export function newClientOperationId(): string {
  const cryptoApi = typeof globalThis === "undefined" ? undefined : globalThis.crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === "function") {
    return cryptoApi.randomUUID();
  }
  // Fallback-и содда: ин калид сирр НЕСТ ва пешбинишавандагии он хатари амниятӣ
  // намесозад — вай танҳо бояд дар доираи ЯК дастгоҳ ягона бошад.
  return `op-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isOutboxAction(value: unknown): value is OutboxAction {
  return typeof value === "string" && (OUTBOX_ACTIONS as readonly string[]).includes(value);
}

/** Сабти хом -> сабти ЭЪТИБОРНОК ё `null`. */
function parseEntry(raw: unknown): OutboxEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const record = raw as Partial<OutboxEntry>;
  if (typeof record.id !== "string" || record.id === "") return null;
  if (!isOutboxAction(record.action)) return null;
  if (typeof record.resourceId !== "string") return null;
  if (typeof record.createdAt !== "number") return null;

  // `syncing` дар диск маънои «tab ҳангоми дархост баста шуд»-ро дорад: ҷавоб
  // ҳеҷ гоҳ нарасид ва мо намедонем, оё сервер онро қабул кард. Сабт ба навбат
  // БАРМЕГАРДАД — маҳз барои ҳамин `Idempotency-Key` вуҷуд дорад, то такрор
  // сатри дуюм насозад.
  const status: OutboxStatus =
    record.status === "synced" ||
    record.status === "failed" ||
    record.status === "conflict" ||
    record.status === "queued"
      ? record.status
      : "queued";

  return {
    id: record.id,
    action: record.action,
    resourceId: record.resourceId,
    expectedVersion: typeof record.expectedVersion === "number" ? record.expectedVersion : null,
    payload:
      typeof record.payload === "object" && record.payload !== null
        ? (record.payload as Record<string, unknown>)
        : {},
    label: typeof record.label === "string" ? record.label : "",
    status,
    attempts: typeof record.attempts === "number" ? record.attempts : 0,
    createdAt: record.createdAt,
    updatedAt: typeof record.updatedAt === "number" ? record.updatedAt : record.createdAt,
    nextAttemptAt: typeof record.nextAttemptAt === "number" ? record.nextAttemptAt : 0,
    error:
      typeof record.error === "object" && record.error !== null
        ? (record.error as OutboxError)
        : null,
  };
}

/**
 * TTL, тозакунии сабтҳои муваффақ ва ҳадди андоза — дар ЯК ҷо.
 *
 * Тартиби партофтан маънодор аст: аввал кӯҳна, баъд муваффақи кӯҳнашуда, ва
 * танҳо дар охир — сабтҳои ХОТИМАВИИ зиёдатӣ. Сабти `queued` ҳеҷ гоҳ барои ҷой
 * кушодан партофта намешавад: маҳз вай кори НАФИРИСТОДАИ корбар аст.
 */
export function pruneOutbox(
  entries: readonly OutboxEntry[],
  now: number = Date.now()
): OutboxEntry[] {
  const alive = entries.filter((entry) => {
    if (now - entry.createdAt > OUTBOX_TTL_MS) return false;
    if (entry.status === "synced" && now - entry.updatedAt > OUTBOX_SYNCED_KEEP_MS) return false;
    return true;
  });
  if (alive.length <= OUTBOX_MAX_ENTRIES) return alive;

  const settled = new Set(["synced", "failed"]);
  const kept: OutboxEntry[] = [];
  let overflow = alive.length - OUTBOX_MAX_ENTRIES;
  for (const entry of alive) {
    if (overflow > 0 && settled.has(entry.status)) {
      overflow -= 1;
      continue;
    }
    kept.push(entry);
  }
  return kept;
}

/** Навбат аз диск. Ҳар хато -> навбати холӣ (ҳеҷ гоҳ партофта намешавад). */
export function readOutbox(now: number = Date.now()): OutboxEntry[] {
  const store = storage();
  if (store === null) return [];

  let raw: string | null = null;
  try {
    raw = store.getItem(OUTBOX_STORAGE_KEY);
  } catch {
    return [];
  }
  if (raw === null || raw === "") return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Сабти вайроншуда фавран бардошта мешавад — вагарна вай то абад мемонад ва
    // ҳар кушодани барнома ҳамон хаторо такрор мекард (дарси `draft.ts`).
    clearOutbox();
    return [];
  }

  if (typeof parsed !== "object" || parsed === null) return [];
  const record = parsed as Partial<StoredOutbox>;
  if (record.schema !== OUTBOX_SCHEMA_VERSION || !Array.isArray(record.entries)) {
    clearOutbox();
    return [];
  }

  const entries = record.entries
    .map(parseEntry)
    .filter((entry): entry is OutboxEntry => entry !== null);
  return pruneOutbox(entries, now);
}

/** Навбатро менависад. `false` — навиштан имконнопазир буд (private mode). */
export function writeOutbox(entries: readonly OutboxEntry[]): boolean {
  const store = storage();
  if (store === null) return false;
  const record: StoredOutbox = { schema: OUTBOX_SCHEMA_VERSION, entries: [...entries] };
  try {
    store.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    // Квота ё private mode. Навбат дар хотираи tab кор мекунад ва ҳамин ҳозир
    // фиристода мешавад; танҳо зинда мондан пас аз бастани tab гум мешавад.
    return false;
  }
}

export function clearOutbox(): void {
  const store = storage();
  if (store === null) return;
  try {
    store.removeItem(OUTBOX_STORAGE_KEY);
  } catch {
    // Ҳеҷ коре карда наметавонем ва ҳеҷ коре лозим нест.
  }
}

// =============================================================================
// 5. Таснифи хато
// =============================================================================

/**
 * `conflict` — сатр дар сервер пеш рафт; `domain` — сервер амалро рад кард;
 * `transient` — дархост НАРАСИД ё сервер муваққатан афтод.
 */
export type OutboxFailureKind = "conflict" | "domain" | "transient";

export interface OutboxFailure {
  kind: OutboxFailureKind;
  error: OutboxError;
}

/**
 * Хатои шабака ≠ хатои домен.
 *
 * Ин ҷудоӣ ҳастаи такрор аст. `4xx`-и домен маънои «дархост РАСИД ва сервер
 * онро рад кард»-ро дорад — такрори он ҳамон ҷавобро меорад ва танҳо трафикро
 * мехӯрад. Хатои шабака ё `5xx` бошад ҳеҷ чиз дар бораи қарори сервер намегӯяд
 * ва маҳз он такрор мешавад.
 *
 * 408/425/429 ошкоро ба гурӯҳи такрор дохиланд, гарчанде `4xx` бошанд: ҳамаашон
 * «ҳозир не, баъдтар»-ро мефаҳмонанд, на «ҳеҷ гоҳ».
 */
export function classifyOutboxFailure(error: unknown): OutboxFailure {
  if (error instanceof ApiClientError) {
    const shared: OutboxError = {
      code: error.code,
      message: error.message,
      status: error.status,
      requestId: error.requestId === "" ? null : error.requestId,
    };
    if (error.status === 409) return { kind: "conflict", error: shared };
    if (error.status === 408 || error.status === 425 || error.status === 429) {
      return { kind: "transient", error: shared };
    }
    if (error.status >= 500) return { kind: "transient", error: shared };
    return { kind: "domain", error: shared };
  }

  // `fetch` дар набудани шабака `TypeError` мепартояд ва он ҳеҷ коди HTTP
  // надорад. Коди `network_error` ҳамон коди `field.errors.*` аст, яъне матн
  // аллакай тарҷума шудааст.
  return {
    kind: "transient",
    error: {
      code: "network_error",
      message: error instanceof Error ? error.message : String(error),
      status: null,
      requestId: null,
    },
  };
}

/** Сабтро пас аз хатои фиристодан ба ҳолати нав мебарад. */
export function applyOutboxFailure(
  entry: OutboxEntry,
  error: unknown,
  now: number = Date.now()
): OutboxEntry {
  const failure = classifyOutboxFailure(error);
  const attempts = entry.attempts + 1;
  const base = { ...entry, attempts, updatedAt: now, error: failure.error };

  // *** КОНФЛИКТ ҲЕҶ ГОҲ ХОМӮШОНА БОЗНАВИШТА НАМЕШАВАД ***
  // Ин ҷо васваса ҳаст: сатрро аз нав хонда, `expected_version`-и тозаро
  // гузошта, дархостро такрор кардан. Маҳз ҳамин кор тағйироти ҲАМКОРи корбарро
  // нест мекунад — ва ҳеҷ кас ҳеҷ гоҳ намефаҳмад, ки чӣ гум шуд. Сабт меистад
  // ва интизори қарори ОДАМ мешавад.
  if (failure.kind === "conflict") return { ...base, status: "conflict" };
  if (failure.kind === "domain") return { ...base, status: "failed" };
  if (attempts >= OUTBOX_MAX_ATTEMPTS) return { ...base, status: "failed" };

  return { ...base, status: "queued", nextAttemptAt: now + outboxBackoffMs(attempts) };
}

// =============================================================================
// 6. Фиристанда
// =============================================================================

export interface OutboxSendInput {
  entry: OutboxEntry;
  /**
   * Ҳамон `entry.id`.
   *
   * Ҷудо дода мешавад, то қарордод ошкор бошад: ҳар фиристанда онро ҳамчун
   * `Idempotency-Key` мебарад. Сарҳади сохтмон дар `packages/api-client` акнун
   * онро ҳам дар `post`, ҳам дар `patch` қабул мекунад (Phase 18).
   */
  idempotencyKey: string;
}

export type OutboxSender = (input: OutboxSendInput) => Promise<unknown>;

export type OutboxSenderMap = Partial<Record<OutboxAction, OutboxSender>>;

/** `expected_version`-и ҳатмӣ; набудани он хатои БАРНОМАСОЗ аст, на корбар. */
function requireVersion(entry: OutboxEntry): number {
  if (entry.expectedVersion === null) {
    throw new Error(`outbox entry "${entry.action}" has no cached expected_version`);
  }
  return entry.expectedVersion;
}

function stringField(entry: OutboxEntry, name: string): string {
  const value = entry.payload[name];
  return typeof value === "string" ? value : "";
}

/**
 * Фиристандагони стандартӣ — вазифаҳои сохтмон.
 *
 * Ҳар яке ҳамон методи `client.construction.tasks.*`-ро даъват мекунад, ки
 * саҳифаи dashboard истифода мебарад. Роҳи дуюми навишт СОХТА НАМЕШАВАД: он
 * рӯзе аз аслӣ ҷудо мешуд ва телефон ҳолати дигар месохт.
 */
export function createFieldTaskSenders(client: ApiClient): OutboxSenderMap {
  const tasks = client.construction.tasks;
  return {
    // Эзоҳ версия НАДОРАД — он ҳолати вазифаро тағйир намедиҳад
    // (`TaskCommentCreateBody` умуман `expected_version` нест).
    "task.comment": ({ entry }) =>
      tasks.addComment(entry.resourceId, { body: stringField(entry, "body") }, entry.id),

    // ДИҚҚАТ: `expected_version` ду маротиба дода мешавад — ҳам дар БАДАН ва ҳам
    // ҳамчун аргументи охирин. Ин такрори қарордоди `@buildhub/types` аст, на
    // хатои ин файл: ҳар `…Body`-и versioned аз `ConstructionVersionBody` мерос
    // мегирад (майдон ҲАТМӢ), ва `http.withVersion` ҳамон қиматро аз нав
    // мегузорад. Ҳамаи саҳифаҳои `(protected)/construction/*` ҳамин тавр
    // мекунанд.
    "task.checklistComplete": ({ entry }) =>
      tasks.completeChecklistItem(
        entry.resourceId,
        stringField(entry, "item"),
        { expected_version: requireVersion(entry), note: stringField(entry, "note") },
        requireVersion(entry),
        entry.id
      ),

    // Калид ин ҷо на ороиш, балки ислоҳи хатои ВОҚЕӢ аст: `PATCH`-и такрорӣ
    // бе он 409 `stale_version` мегирифт (навишти якум версияро сарф кардааст)
    // ва `task-detail-view.tsx` banner-и конфликти БАРДУРӮҒ нишон медод.
    "task.progress": ({ entry }) =>
      tasks.update(
        entry.resourceId,
        {
          expected_version: requireVersion(entry),
          progress_percent: stringField(entry, "progress_percent"),
        },
        requireVersion(entry),
        entry.id
      ),

    // Гузариш дар ОФЛАЙН ба навбат намеравад (ниг. `OFFLINE_SAFE_ACTIONS`);
    // фиристанда ин ҷо барои ҳолати ОНЛАЙН аст, ки ҳамон роҳи ягонаро истифода
    // мебарад ва аз он 409 -> `conflict`-ро ройгон мегирад.
    //
    // `to_status` аз навбат ҳамчун САТР меояд ва `ConstructionTaskStatus`-и
    // танг мешавад. Санҷиши шакл ин ҷо нест ва ин қасдан: қимат аз
    // `allowed_transitions`-и СЕРВЕР омадааст ва рӯйхати иҷозатдодашуда дар
    // мизоҷ такрор НАМЕШАВАД (қоидаи қатъии лоиҳа).
    "task.transition": ({ entry }) =>
      tasks.transition(
        entry.resourceId,
        {
          expected_version: requireVersion(entry),
          to_status: stringField(entry, "to_status") as ConstructionTaskStatus,
          reason: stringField(entry, "reason"),
        },
        requireVersion(entry),
        entry.id
      ),
  };
}

// =============================================================================
// 7. Гардиши навбат
// =============================================================================

export interface RunOutboxOptions {
  now?: () => number;
  /** Пас аз ҳар қадам — то UI ҳолати «мефиристад»-ро бинад. */
  onStep?: (entries: readonly OutboxEntry[]) => void;
  /** Пас аз фиристодани МУВАФФАҚ — то экран сатри тозаро аз нав кашад. */
  onSynced?: (entry: OutboxEntry, result: unknown) => void;
}

/**
 * Як гардиши навбат — сабтҳои омода бо тартиби ВОРИДШАВӢ.
 *
 * *** ЧАРО ПАЙДАРПАЙ ВА НА МУВОЗӢ ***
 * Ду амали як вазифа ҳарду `expected_version`-и кэшшуда доранд. Дар иҷрои
 * мувозӣ дуюмаш ҳатман 409 мегирифт — ва корбар конфликти СОХТА медид, ки
 * ҳеҷ ҳамкоре насохта буд. Тартиб ҳамон тартиби зарбаи ангушт мемонад.
 *
 * *** ЧАРО ПАС АЗ ХАТОИ ШАБАКА МЕИСТАД ***
 * Агар дархост аз сабаби набудани шабака афтод, ҳамаи сабтҳои дигар низ
 * меафтанд. Давом додан танҳо шумораи кӯшишҳоро беҳуда месӯзонд ва ҳамаро
 * зудтар ба `failed` мебурд.
 */
export async function runOutbox(
  entries: readonly OutboxEntry[],
  senders: OutboxSenderMap,
  options: RunOutboxOptions = {}
): Promise<OutboxEntry[]> {
  const clock = options.now ?? Date.now;
  const working = [...entries];

  for (let index = 0; index < working.length; index += 1) {
    const entry = working[index];
    if (entry === undefined) continue;
    if (entry.status !== "queued") continue;
    if (entry.nextAttemptAt > clock()) continue;

    const sender = senders[entry.action];
    // Фиристандаи сабтнашуда: сабт дар навбат мемонад. Ин ҳолати танзим аст, на
    // хатои корбар — партофтани кори ӯ аз сабаби камбудии рамз нораво мебуд.
    if (sender === undefined) continue;

    working[index] = { ...entry, status: "syncing", updatedAt: clock() };
    options.onStep?.(working);

    try {
      const result = await sender({ entry, idempotencyKey: entry.id });
      working[index] = {
        ...working[index],
        status: "synced",
        error: null,
        updatedAt: clock(),
      } as OutboxEntry;
      options.onSynced?.(working[index] as OutboxEntry, result);
      options.onStep?.(working);
    } catch (error) {
      const failed = applyOutboxFailure(working[index] as OutboxEntry, error, clock());
      working[index] = failed;
      options.onStep?.(working);
      if (failed.status === "queued") break;
    }
  }

  return working;
}

// =============================================================================
// 8. Анбори МОДУЛӢ
// =============================================================================
//
// *** ЧАРО АНБОРИ МОДУЛӢ, НА `useState` ***
// Навбат ба ЯК компонент тааллуқ надорад: онро ҳам «Вазифаҳо», ҳам детали
// вазифа ва ҳам навори ҳолат мебинанд. Бо `useState`-и маҳаллӣ ҳар яке нусхаи
// худро мегирифт ва баъди фиристодан яке «3 дар навбат», дигаре «0»-ро нишон
// медод. `useSyncExternalstore` ҳамон нақшаи `useOnline` аст — як манбаи
// ҳақиқат ва снапшоти устувор.

const EMPTY_ENTRIES: readonly OutboxEntry[] = [];

let cache: OutboxEntry[] | null = null;
const listeners = new Set<() => void>();

function snapshot(): readonly OutboxEntry[] {
  if (cache === null) cache = readOutbox();
  return cache;
}

function commit(next: readonly OutboxEntry[]): void {
  cache = pruneOutbox(next);
  writeOutbox(cache);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Анборро ба ҳолати аввала бармегардонад — ТАНҲО барои тест.
 *
 * Бе он ҳар тест кэши тести пешинро мерос мегирифт ва тартиби иҷро натиҷаро
 * тағйир медод.
 */
export function resetFieldOutboxStore(): void {
  cache = null;
  clearOutbox();
  for (const listener of listeners) listener();
}

// =============================================================================
// 9. Hook
// =============================================================================

export interface OutboxEnqueueInput {
  action: OutboxAction;
  resourceId: string;
  expectedVersion?: number | null;
  payload?: Record<string, unknown>;
  label?: string;
}

export interface FieldOutboxState {
  entries: readonly OutboxEntry[];
  /** Сабтҳои ҳанӯз нафиристода (`queued` + `syncing`). */
  pending: readonly OutboxEntry[];
  conflicts: readonly OutboxEntry[];
  failures: readonly OutboxEntry[];
  syncing: boolean;
  /**
   * Амалро ба навбат мегузорад ва ҳамон лаҳза кӯшиши фиристодан мекунад.
   *
   * `OfflineActionBlockedError` мепартояд, агар шабака набошад ва амал дар
   * `OFFLINE_SAFE_ACTIONS` набошад. `OutboxFullError` — агар навбат пур бошад.
   */
  enqueue: (input: OutboxEnqueueInput) => OutboxEntry;
  /** Гардиши дастӣ (тугмаи «Такрор»). */
  flush: () => Promise<void>;
  /** Сабти НОМУВАФФАҚРО аз нав ба навбат мегузорад. */
  retry: (id: string) => void;
  /** Сабтро мебардорад (корбар аз амал даст кашид). */
  discard: (id: string) => void;
  /** Ҳамаи сабтҳои хотимавиро тоза мекунад. */
  clearSettled: () => void;
}

export interface UseFieldOutboxOptions {
  senders: OutboxSenderMap;
  /** Пас аз фиристодани муваффақ — экран маълумотро аз нав мекашад. */
  onSynced?: (entry: OutboxEntry) => void;
}

export function useFieldOutbox(options: UseFieldOutboxOptions): FieldOutboxState {
  const { senders, onSynced } = options;
  const entries = useSyncExternalStore(subscribe, snapshot, () => EMPTY_ENTRIES);

  // *** ЧАРО `useRef` ВА НА `useMemo`/ВОБАСТАГӢ ***
  // `senders` дар ҷои даъват аксаран объекти НАВи ҳар render аст. Агар `flush`
  // ба он вобаста мешуд, занҷири зерин пайдо мешавад: commit -> render ->
  // `flush`-и нав -> эффект аз нав -> `flush()` -> commit. Ин ҳалқаи беохири
  // ВОҚЕИСТ (тести «офлайн -> онлайн» маҳз дар он овезон шуд). Ref қиматро
  // тоза мекунад ва `flush` identity-и устувор мегирад.
  const sendersRef = useRef(senders);
  sendersRef.current = senders;
  const syncedRef = useRef(onSynced);
  syncedRef.current = onSynced;

  const flush = useCallback(async (): Promise<void> => {
    // Дархост дар офлайн ҳам МЕРАВАД (ҳамон қоидаи `useOnline`: `true`-и
    // браузер кафолат нест). Вале дар ҳолати ошкорои офлайн он бешубҳа меафтад
    // ва танҳо шумораи кӯшишҳоро мехӯрад — бинобар ин ин ҷо бознигоҳ дошта
    // мешавад ва рӯйдоди `online` онро худаш аз нав меандозад.
    if (!isOnlineNow()) return;
    const next = await runOutbox(snapshot(), sendersRef.current, {
      onStep: (partial) => commit(partial),
      onSynced: (entry) => syncedRef.current?.(entry),
    });
    commit(next);
  }, []);

  // Бозгашти шабака -> гардиши худкор. Маҳз ин чиз навбатро аз «рӯйхати
  // орзуҳо» ба механизми кор фарқ мекунад.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = (): void => {
      void flush();
    };
    window.addEventListener("online", onOnline);
    // Ва як гардиш ҳангоми монтаж: tab метавонад дар ҳолати офлайн баста шуда
    // бошад ва ҳозир аллакай пайваст бошад — рӯйдоди `online` он гоҳ ҳеҷ гоҳ
    // намеояд.
    void flush();
    return () => window.removeEventListener("online", onOnline);
  }, [flush]);

  const enqueue = useCallback(
    (input: OutboxEnqueueInput): OutboxEntry => {
      if (!isOnlineNow() && !isOfflineSafeAction(input.action)) {
        throw new OfflineActionBlockedError(input.action);
      }
      const current = snapshot();
      if (current.filter((entry) => entry.status === "queued").length >= OUTBOX_MAX_ENTRIES) {
        throw new OutboxFullError(OUTBOX_MAX_ENTRIES);
      }

      const now = Date.now();
      const entry: OutboxEntry = {
        id: newClientOperationId(),
        action: input.action,
        resourceId: input.resourceId,
        expectedVersion: input.expectedVersion ?? null,
        payload: input.payload ?? {},
        label: input.label ?? "",
        status: "queued",
        attempts: 0,
        createdAt: now,
        updatedAt: now,
        nextAttemptAt: 0,
        error: null,
      };
      commit([...current, entry]);
      void flush();
      return entry;
    },
    [flush]
  );

  const retry = useCallback(
    (id: string) => {
      const next = snapshot().map((entry) =>
        entry.id === id && (entry.status === "failed" || entry.status === "conflict")
          ? { ...entry, status: "queued" as const, attempts: 0, nextAttemptAt: 0, error: null }
          : entry
      );
      commit(next);
      // *** ЧАРО `flush` ИН ҶО ЛОЗИМ АСТ ***
      //
      // `commit` танҳо ҳолати сабтро ба `queued` бармегардонад. Ҳеҷ эффект ба
      // `entries` вобаста нест, бинобар ин то рӯйдоди `online` ё монтажи
      // навбатӣ ҲЕҶ дархост намерафт — тугмаи «Аз нав фиристодан» ба назар кор
      // мекард ва дар амал ҳеҷ кор намекард.
      //
      // Тести E2E инро ченкунӣ кард: пас аз пахши тугма дар шаш сония сифр
      // POST. Маҳз ҳамон «муваффақияти дурӯғ», ки ин лоиҳа манъ мекунад.
      void flush();
    },
    [flush]
  );

  const discard = useCallback((id: string) => {
    commit(snapshot().filter((entry) => entry.id !== id));
  }, []);

  const clearSettled = useCallback(() => {
    commit(snapshot().filter((entry) => entry.status === "queued" || entry.status === "syncing"));
  }, []);

  const pending = useMemo(
    () => entries.filter((entry) => entry.status === "queued" || entry.status === "syncing"),
    [entries]
  );
  const conflicts = useMemo(
    () => entries.filter((entry) => entry.status === "conflict"),
    [entries]
  );
  const failures = useMemo(() => entries.filter((entry) => entry.status === "failed"), [entries]);

  return {
    entries,
    pending,
    conflicts,
    failures,
    syncing: entries.some((entry) => entry.status === "syncing"),
    enqueue,
    flush,
    retry,
    discard,
    clearSettled,
  };
}
