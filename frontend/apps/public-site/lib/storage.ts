// Нигоҳдории интихоби корбар дар браузер (дилхоҳҳо ва муқоиса, Phase 4.11).
//
// ЧАРО ҚАБАТИ ҶУДОГОНА, НА `localStorage`-и мустақим:
//
//   1. **Изолятсияи tenant.** Як браузер метавонад сайти чанд ширкатро кушояд
//      (зерсоҳа, роҳи `/c/<slug>`, домени худӣ). Калид ҳатман бо slug-и tenant
//      номбар мешавад — вагарна квартираҳои ширкати A дар сайти ширкати B
//      пайдо мешуданд.
//   2. **Ҳеҷ хато напартофтан.** SSR (`window` нест), режими хусусии Safari
//      (`setItem` `QuotaExceededError` мепартояд), сиёсати cookie-и қатъии
//      браузер (`localStorage` худаш дастрас нест) — дар ҳамаи ин ҳолатҳо
//      сайт бояд КОР КУНАД, танҳо интихоб нигоҳ дошта намешавад.
//   3. **JSON-и вайрон.** Мазмуни `localStorage` маълумоти БОВАРИНОКРАС нест:
//      корбар, extension ё версияи кӯҳнаи сайт метавонад ҳар чиро он ҷо
//      гузорад. Ҳар қимат аз тозакунии қатъӣ мегузарад ва қимати вайрон
//      хомӯшона партофта мешавад.
//   4. **Синхронизатсияи tab-ҳо.** Рӯйдоди `storage` танҳо дар tab-ҳои ДИГАР
//      меояд, бинобар ин тағйири худӣ ва тағйири бегона ҳарду ба як роҳи
//      ягона (`emit`) мерасанд.
//
// Модул ба React вобаста НЕСТ (ҳеҷ import-и react) — маҳз аз ҳамин сабаб он
// ҳам дар тести холиси vitest, ҳам дар компонент кор мекунад.

/** Префикси ҳамаи калидҳои сайти оммавӣ. */
export const PUBLIC_STORAGE_PREFIX = "bh.pub";

/** Ҳадди дарозии як идентификатор (slug-и оммавӣ). */
export const MAX_SELECTION_ID_LENGTH = 160;

/**
 * Шакли иҷозатдодашудаи идентификатор.
 *
 * Танҳо slug-и оммавӣ ё UUID мегузарад. Ин ҳимояи қабати нигоҳдорист: агар
 * калиди `localStorage` дастӣ бо матни худсарона пур карда шавад, он матн ҳеҷ
 * гоҳ ба URL-и дархост намеафтад.
 */
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/** Массиви холии ЯГОНА — барои муқоисаи истинодӣ дар `useSyncExternalStore`. */
const EMPTY: readonly string[] = Object.freeze([]);

/** Версияи формати нигоҳдорӣ (тағйири шакл дар оянда бе талафот). */
const FORMAT_VERSION = 1;

/** Як банди нигоҳдошташуда. */
interface StoredEntry {
  id: string;
  /** Вақти илова (ms) — тартиби «охирин боло» аз ҳамин меояд. */
  at: number;
}

/** Натиҷаи амали тағйирдиҳанда. */
export type SelectionChange =
  | "added"
  | "removed"
  | "duplicate"
  | "limit"
  | "invalid";

export interface SelectionStore {
  /** Калиди пурраи `localStorage`. */
  readonly key: string;
  /** Ҳадди шумораи бандҳо. */
  readonly limit: number;
  subscribe(listener: () => void): () => void;
  /** Ҳолати ҷорӣ; истиноди массив то тағйири воқеӣ УСТУВОР мемонад. */
  getSnapshot(): readonly string[];
  /** Ҳолати сервер — ҳамеша холӣ (дар сервер ҳеҷ интихоби корбар нест). */
  getServerSnapshot(): readonly string[];
  has(id: string): boolean;
  add(id: string): SelectionChange;
  remove(id: string): SelectionChange;
  toggle(id: string): SelectionChange;
  removeMany(ids: readonly string[]): void;
  /** Ҳолатро пурра иваз мекунад (масалан аз пайванди `?ids=`). */
  replace(ids: readonly string[]): void;
  clear(): void;
  /**
   * Оё интихоб воқеан нигоҳ дошта мешавад?
   *
   * `false` дар SSR ва дар режими хусусӣ — интерфейс ба корбар қайди мулоим
   * нишон медиҳад, вале кор карданро давом медиҳад (ҳолат дар хотираи tab).
   */
  isPersistent(): boolean;
}

// --- дастрасӣ ба худи `localStorage` ---------------------------------------

/** `null` = ҳанӯз санҷида нашуда; `false` = дастнорас. */
let storageProbe: Storage | false | null = null;

/**
 * `localStorage`-и кориро бармегардонад ё `null`.
 *
 * Санҷиш маҳз бо НАВИШТАН аст: дар режими хусусии Safari объект вуҷуд дорад,
 * вале `setItem` хато мепартояд — санҷиши `typeof window.localStorage` кофӣ
 * нест.
 */
function resolveStorage(): Storage | null {
  if (storageProbe !== null) return storageProbe === false ? null : storageProbe;
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      storageProbe = false;
      return null;
    }
    const probeKey = `${PUBLIC_STORAGE_PREFIX}.__probe__`;
    window.localStorage.setItem(probeKey, "1");
    window.localStorage.removeItem(probeKey);
    storageProbe = window.localStorage;
    return storageProbe;
  } catch {
    storageProbe = false;
    return null;
  }
}

// --- тозакунии маълумот -----------------------------------------------------

/** Оё идентификатор эътимоднок аст? */
export function isValidSelectionId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= MAX_SELECTION_ID_LENGTH &&
    ID_PATTERN.test(value)
  );
}

/**
 * Рӯйхати идентификаторҳоро тоза мекунад: қиматҳои нодуруст партофта,
 * такрорҳо хориҷ ва ҳад риоя мешавад.
 */
export function normalizeSelectionIds(
  values: readonly unknown[],
  limit: number,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (!isValidSelectionId(value)) continue;
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
    if (result.length >= limit) break;
  }
  return result;
}

/**
 * Матни хоми `localStorage` -> бандҳои эътимоднок.
 *
 * Ҳар шакли ғайричашмдошт (JSON-и вайрон, адад, сатр, объекти бегона) ба
 * рӯйхати ХОЛӢ меафтад — ин ҷо ҳеҷ гоҳ хато партофта намешавад.
 */
export function parseStoredEntries(raw: string | null, limit: number): StoredEntry[] {
  if (raw === null || raw === "") return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  // Формати кӯҳна (массиви оддӣ) ҳам қабул мешавад — навсозии сайт набояд
  // интихоби корбарро нест кунад.
  const rawItems: unknown[] = Array.isArray(parsed)
    ? parsed
    : typeof parsed === "object" && parsed !== null
      ? Array.isArray((parsed as { items?: unknown }).items)
        ? ((parsed as { items: unknown[] }).items)
        : []
      : [];

  const seen = new Set<string>();
  const entries: StoredEntry[] = [];
  for (const item of rawItems) {
    const id =
      typeof item === "string"
        ? item
        : typeof item === "object" && item !== null
          ? (item as { id?: unknown }).id
          : undefined;
    if (!isValidSelectionId(id)) continue;
    if (seen.has(id)) continue;
    const rawAt =
      typeof item === "object" && item !== null ? (item as { at?: unknown }).at : undefined;
    const at = typeof rawAt === "number" && Number.isFinite(rawAt) ? rawAt : 0;
    seen.add(id);
    entries.push({ id, at });
    if (entries.length >= limit) break;
  }
  return entries;
}

function serializeEntries(entries: readonly StoredEntry[]): string {
  return JSON.stringify({ v: FORMAT_VERSION, items: entries });
}

// --- калиди tenant ----------------------------------------------------------

/**
 * Калиди tenant-scoped: `bh.pub.<tenant>.<name>`.
 *
 * Slug тоза карда мешавад (танҳо ҳарф, рақам, `-`, `_`): нуқта ҷудокунандаи
 * қисмҳои калид аст ва slug-и вайрон набояд онро бишканад.
 */
export function publicStorageKey(tenantSlug: string, name: string): string {
  const safe = tenantSlug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${PUBLIC_STORAGE_PREFIX}.${safe === "" ? "unknown" : safe}.${name}`;
}

// --- худи store -------------------------------------------------------------

/** Реестр: як калид -> ЯК store (ду hook бо як калид як ҳолатро мебинанд). */
const registry = new Map<string, SelectionStore>();

function createSelectionStore(key: string, limit: number): SelectionStore {
  const listeners = new Set<() => void>();
  let entries: StoredEntry[] | null = null;
  let snapshot: readonly string[] = EMPTY;
  let windowListener: ((event: StorageEvent) => void) | null = null;

  function persist(): void {
    const storage = resolveStorage();
    if (storage === null || entries === null) return;
    try {
      storage.setItem(key, serializeEntries(entries));
    } catch {
      // Ҷой нест ё навиштан манъ аст — ҳолат дар хотираи tab мемонад ва
      // интерфейс кор карданро давом медиҳад.
    }
  }

  function applyEntries(next: StoredEntry[]): void {
    entries = next;
    const ids = next.map((entry) => entry.id);
    // Истиноди устувор: агар мазмун иваз нашуда бошад, ҳамон массив
    // бармегардад — вагарна `useSyncExternalStore` ба ҳалқаи беохир меафтод.
    const changed =
      ids.length !== snapshot.length || ids.some((id, index) => id !== snapshot[index]);
    if (changed) snapshot = ids.length === 0 ? EMPTY : Object.freeze(ids);
  }

  function load(): void {
    const storage = resolveStorage();
    let raw: string | null = null;
    if (storage !== null) {
      try {
        raw = storage.getItem(key);
      } catch {
        raw = null;
      }
    }
    applyEntries(parseStoredEntries(raw, limit));
  }

  function emit(): void {
    for (const listener of [...listeners]) listener();
  }

  function mutate(next: StoredEntry[]): void {
    const before = snapshot;
    applyEntries(next);
    persist();
    if (before !== snapshot) emit();
  }

  function ensureLoaded(): void {
    if (entries === null) load();
  }

  function addId(id: string): SelectionChange {
    if (!isValidSelectionId(id)) return "invalid";
    ensureLoaded();
    const current = entries ?? [];
    if (current.some((entry) => entry.id === id)) return "duplicate";
    if (current.length >= limit) return "limit";
    mutate([...current, { id, at: Date.now() }]);
    return "added";
  }

  function removeId(id: string): SelectionChange {
    if (!isValidSelectionId(id)) return "invalid";
    ensureLoaded();
    const current = entries ?? [];
    if (!current.some((entry) => entry.id === id)) return "duplicate";
    mutate(current.filter((entry) => entry.id !== id));
    return "removed";
  }

  function handleStorageEvent(event: StorageEvent): void {
    // `key === null` -> `localStorage.clear()` дар tab-и дигар.
    if (event.key !== null && event.key !== key) return;
    const before = snapshot;
    load();
    if (before !== snapshot) emit();
  }

  return {
    key,
    limit,

    subscribe(listener: () => void): () => void {
      ensureLoaded();
      listeners.add(listener);
      if (windowListener === null && typeof window !== "undefined") {
        windowListener = handleStorageEvent;
        window.addEventListener("storage", windowListener);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && windowListener !== null && typeof window !== "undefined") {
          window.removeEventListener("storage", windowListener);
          windowListener = null;
        }
      };
    },

    getSnapshot(): readonly string[] {
      ensureLoaded();
      return snapshot;
    },

    getServerSnapshot(): readonly string[] {
      return EMPTY;
    },

    has(id: string): boolean {
      ensureLoaded();
      return snapshot.includes(id);
    },

    add: addId,

    remove: removeId,

    toggle(id: string): SelectionChange {
      if (!isValidSelectionId(id)) return "invalid";
      ensureLoaded();
      return (entries ?? []).some((entry) => entry.id === id) ? removeId(id) : addId(id);
    },

    removeMany(ids: readonly string[]): void {
      ensureLoaded();
      const drop = new Set(ids);
      const current = entries ?? [];
      const next = current.filter((entry) => !drop.has(entry.id));
      if (next.length !== current.length) mutate(next);
    },

    replace(ids: readonly string[]): void {
      ensureLoaded();
      const previous = new Map((entries ?? []).map((entry) => [entry.id, entry.at]));
      const now = Date.now();
      mutate(
        normalizeSelectionIds(ids, limit).map((id) => ({
          id,
          at: previous.get(id) ?? now,
        })),
      );
    },

    clear(): void {
      ensureLoaded();
      if ((entries ?? []).length === 0) return;
      const storage = resolveStorage();
      if (storage !== null) {
        try {
          storage.removeItem(key);
        } catch {
          // ҳамон сабаби `persist` — хато ба корбар намерасад
        }
      }
      const before = snapshot;
      applyEntries([]);
      if (before !== snapshot) emit();
    },

    isPersistent(): boolean {
      return resolveStorage() !== null;
    },
  };
}

/** Store-и ягона барои калиди додашуда. */
export function getSelectionStore(key: string, limit: number): SelectionStore {
  const existing = registry.get(key);
  if (existing) return existing;
  const created = createSelectionStore(key, limit);
  registry.set(key, created);
  return created;
}

/**
 * Ҳолати модулро ба нуқтаи сифр бармегардонад (ТАНҲО барои тест).
 *
 * Реестр ва натиҷаи санҷиши `localStorage` глобалӣ мебошанд; бе ин функсия як
 * тест ба тести дигар таъсир мекард.
 */
export function resetPublicStorageForTests(): void {
  registry.clear();
  storageProbe = null;
}
