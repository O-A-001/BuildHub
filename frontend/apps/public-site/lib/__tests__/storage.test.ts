// Тестҳои қабати нигоҳдорӣ (Phase 4.11).
//
// Диққати асосӣ ба ҲОЛАТҲОИ ВАЙРОН аст: маҳз онҳо дар маҳсулот сайтро
// мешикананд — JSON-и вайрон, ҳадди шумора, набудани `localStorage` ва
// тағйир дар tab-и дигар.

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  getSelectionStore,
  isValidSelectionId,
  normalizeSelectionIds,
  parseStoredEntries,
  publicStorageKey,
  resetPublicStorageForTests,
} from "../storage";

const KEY = "bh.pub.acme.favorites";

beforeEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

afterEach(() => {
  window.localStorage.clear();
  resetPublicStorageForTests();
});

describe("publicStorageKey", () => {
  it("scopes the key to the tenant", () => {
    expect(publicStorageKey("acme", "favorites")).toBe("bh.pub.acme.favorites");
    expect(publicStorageKey("other", "favorites")).toBe("bh.pub.other.favorites");
  });

  it("sanitises a slug that would break the key layout", () => {
    // Нуқта ҷудокунандаи қисмҳои калид аст — slug набояд онро бишканад.
    expect(publicStorageKey("Ac.Me Corp", "compare")).toBe("bh.pub.ac-me-corp.compare");
    expect(publicStorageKey("   ", "compare")).toBe("bh.pub.unknown.compare");
  });
});

describe("isValidSelectionId", () => {
  it("accepts public slugs and rejects anything else", () => {
    expect(isValidSelectionId("e2e-apt-building-apt-101")).toBe(true);
    expect(isValidSelectionId("af6912a5-a516-4f3b-9034-2012db373f6b")).toBe(true);
    expect(isValidSelectionId("")).toBe(false);
    expect(isValidSelectionId("-leading-dash")).toBe(false);
    expect(isValidSelectionId("with space")).toBe(false);
    expect(isValidSelectionId("../../etc/passwd")).toBe(false);
    expect(isValidSelectionId("<script>")).toBe(false);
    expect(isValidSelectionId("a".repeat(161))).toBe(false);
    expect(isValidSelectionId(42)).toBe(false);
    expect(isValidSelectionId(null)).toBe(false);
  });
});

describe("normalizeSelectionIds", () => {
  it("drops invalid values, removes duplicates and applies the limit", () => {
    expect(normalizeSelectionIds(["a", "a", "b bad", "b", null, 7, "c"], 2)).toEqual([
      "a",
      "b",
    ]);
  });
});

describe("parseStoredEntries", () => {
  it("returns an empty list for corrupt JSON instead of throwing", () => {
    expect(() => parseStoredEntries("{not json", 50)).not.toThrow();
    expect(parseStoredEntries("{not json", 50)).toEqual([]);
    expect(parseStoredEntries("null", 50)).toEqual([]);
    expect(parseStoredEntries("42", 50)).toEqual([]);
    expect(parseStoredEntries('"a string"', 50)).toEqual([]);
    expect(parseStoredEntries(null, 50)).toEqual([]);
  });

  it("keeps only well-formed entries from a partly broken payload", () => {
    const raw = JSON.stringify({
      v: 1,
      items: [{ id: "good-one", at: 5 }, { id: "" }, { at: 9 }, "good-two", 17, null],
    });
    expect(parseStoredEntries(raw, 50)).toEqual([
      { id: "good-one", at: 5 },
      { id: "good-two", at: 0 },
    ]);
  });

  it("accepts the legacy plain-array format", () => {
    expect(parseStoredEntries('["one","two"]', 50)).toEqual([
      { id: "one", at: 0 },
      { id: "two", at: 0 },
    ]);
  });

  it("applies the limit while parsing", () => {
    const raw = JSON.stringify({ v: 1, items: ["a", "b", "c", "d"] });
    expect(parseStoredEntries(raw, 2).map((entry) => entry.id)).toEqual(["a", "b"]);
  });
});

describe("selection store", () => {
  it("adds, toggles and removes ids and persists them", () => {
    const store = getSelectionStore(KEY, 50);
    expect(store.getSnapshot()).toEqual([]);

    expect(store.add("one")).toBe("added");
    expect(store.add("one")).toBe("duplicate");
    expect(store.add("two")).toBe("added");
    expect(store.getSnapshot()).toEqual(["one", "two"]);
    expect(store.has("two")).toBe(true);

    expect(store.toggle("two")).toBe("removed");
    expect(store.getSnapshot()).toEqual(["one"]);

    // Ҳолат воқеан дар `localStorage` аст.
    const raw = window.localStorage.getItem(KEY);
    expect(raw).not.toBeNull();
    expect(parseStoredEntries(raw, 50).map((entry) => entry.id)).toEqual(["one"]);
  });

  it("rejects a malformed id without touching the state", () => {
    const store = getSelectionStore(KEY, 50);
    expect(store.add("bad id")).toBe("invalid");
    expect(store.getSnapshot()).toEqual([]);
  });

  it("enforces the limit", () => {
    const store = getSelectionStore(KEY, 3);
    expect(store.add("a")).toBe("added");
    expect(store.add("b")).toBe("added");
    expect(store.add("c")).toBe("added");
    expect(store.add("d")).toBe("limit");
    expect(store.getSnapshot()).toEqual(["a", "b", "c"]);
  });

  it("keeps a stable snapshot reference until the content changes", () => {
    const store = getSelectionStore(KEY, 50);
    const first = store.getSnapshot();
    expect(store.getSnapshot()).toBe(first);
    store.add("one");
    const second = store.getSnapshot();
    expect(second).not.toBe(first);
    expect(store.getSnapshot()).toBe(second);
    // Амали бенатиҷа истинодро иваз намекунад -> `useSyncExternalStore` ором.
    store.remove("missing");
    expect(store.getSnapshot()).toBe(second);
  });

  it("notifies subscribers and stops after unsubscribe", () => {
    const store = getSelectionStore(KEY, 50);
    let calls = 0;
    const unsubscribe = store.subscribe(() => {
      calls += 1;
    });
    store.add("one");
    expect(calls).toBe(1);
    unsubscribe();
    store.add("two");
    expect(calls).toBe(1);
  });

  it("replaces the whole selection and applies the limit", () => {
    const store = getSelectionStore(KEY, 2);
    store.replace(["a", "b", "c", "bad id"]);
    expect(store.getSnapshot()).toEqual(["a", "b"]);
  });

  it("removes several ids at once", () => {
    const store = getSelectionStore(KEY, 50);
    store.replace(["a", "b", "c"]);
    store.removeMany(["a", "c", "never-there"]);
    expect(store.getSnapshot()).toEqual(["b"]);
  });

  it("clears the key entirely", () => {
    const store = getSelectionStore(KEY, 50);
    store.replace(["a", "b"]);
    store.clear();
    expect(store.getSnapshot()).toEqual([]);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("returns the same store for the same key", () => {
    expect(getSelectionStore(KEY, 50)).toBe(getSelectionStore(KEY, 50));
  });

  it("keeps tenants isolated", () => {
    const acme = getSelectionStore(publicStorageKey("acme", "favorites"), 50);
    const other = getSelectionStore(publicStorageKey("other", "favorites"), 50);
    acme.add("one");
    expect(other.getSnapshot()).toEqual([]);
  });

  it("returns an empty server snapshot", () => {
    const store = getSelectionStore(KEY, 50);
    store.add("one");
    expect(store.getServerSnapshot()).toEqual([]);
  });
});

describe("cross-tab synchronisation", () => {
  it("picks up a change made in another tab", () => {
    const store = getSelectionStore(KEY, 50);
    let calls = 0;
    store.subscribe(() => {
      calls += 1;
    });

    window.localStorage.setItem(KEY, JSON.stringify({ v: 1, items: ["from-other-tab"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }));

    expect(store.getSnapshot()).toEqual(["from-other-tab"]);
    expect(calls).toBe(1);
  });

  it("reacts to a full localStorage clear (key === null)", () => {
    const store = getSelectionStore(KEY, 50);
    store.subscribe(() => {});
    store.add("one");

    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent("storage", { key: null }));

    expect(store.getSnapshot()).toEqual([]);
  });

  it("ignores events for other keys", () => {
    const store = getSelectionStore(KEY, 50);
    store.subscribe(() => {});
    store.add("one");

    window.localStorage.setItem("bh.pub.other.favorites", JSON.stringify({ items: ["x"] }));
    window.dispatchEvent(new StorageEvent("storage", { key: "bh.pub.other.favorites" }));

    expect(store.getSnapshot()).toEqual(["one"]);
  });
});

describe("without a usable localStorage", () => {
  const original = Object.getOwnPropertyDescriptor(window, "localStorage");

  afterEach(() => {
    if (original) Object.defineProperty(window, "localStorage", original);
    resetPublicStorageForTests();
  });

  it("never throws when the property itself is blocked", () => {
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get() {
        throw new Error("access denied");
      },
    });
    resetPublicStorageForTests();

    const store = getSelectionStore(KEY, 50);
    expect(() => store.getSnapshot()).not.toThrow();
    expect(store.isPersistent()).toBe(false);
    // Ҳолат дар хотираи tab кор мекунад — интерфейс намемирад.
    expect(store.add("one")).toBe("added");
    expect(store.getSnapshot()).toEqual(["one"]);
    expect(() => store.clear()).not.toThrow();
  });

  it("survives a private-mode setItem that throws", () => {
    const fake: Pick<Storage, "getItem" | "setItem" | "removeItem"> = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
      removeItem: () => undefined,
    };
    Object.defineProperty(window, "localStorage", {
      configurable: true,
      get: () => fake as unknown as Storage,
    });
    resetPublicStorageForTests();

    const store = getSelectionStore(KEY, 50);
    expect(store.isPersistent()).toBe(false);
    expect(() => store.add("one")).not.toThrow();
    expect(store.getSnapshot()).toEqual(["one"]);
  });
});
