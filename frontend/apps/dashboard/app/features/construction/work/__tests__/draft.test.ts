// Autosave-и БЕХАТАРи ҳисоботи рӯзона.
//
// Ҳар як тести ин файл як хатари ВОҚЕИИ маълумотро мепӯшонад:
//   * draft-и кӯҳна болои маълумоти нави сервер;
//   * draft-и шакли дигар пас аз тағйири форма;
//   * draft-и як моҳ пеш;
//   * `localStorage`-и дастнорас (реҷаи private) — форма набояд афтад.

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  DRAFT_KEY_PREFIX,
  DRAFT_SCHEMA_VERSION,
  DRAFT_TTL_MS,
  draftKey,
  dropDraft,
  loadDraft,
  saveDraft,
} from "../draft";

interface Payload {
  worker_count: string;
}

beforeEach(() => {
  window.localStorage.clear();
});

describe("draftKey", () => {
  it("ҳисоботи МАВҶУДА бо ID калид мегирад", () => {
    expect(draftKey({ reportId: "r-1" })).toBe(`${DRAFT_KEY_PREFIX}id.r-1`);
  });

  it("ҳисоботи НАВ бо лоиҳа + сана + баст калид мегирад", () => {
    // Ду объект дар як рӯз ду сабти ҶУДОГОНА мебошанд; калиди умумӣ онҳоро
    // омехта мекард.
    const a = draftKey({ project: "p-1", reportDate: "2026-08-03", shift: "day" });
    const b = draftKey({ project: "p-2", reportDate: "2026-08-03", shift: "day" });
    expect(a).not.toBe(b);
  });
});

describe("saveDraft / loadDraft", () => {
  it("сабт ва хониши оддӣ", () => {
    const key = draftKey({ reportId: "r-1" });
    expect(saveDraft<Payload>(key, { worker_count: "12" }, 3)).toBe(true);

    const loaded = loadDraft<Payload>(key, 3);
    expect(loaded?.payload.worker_count).toBe("12");
    expect(loaded?.rowVersion).toBe(3);
  });

  it("версияи ФАРҚКУНАНДАи сервер draft-ро рад мекунад", () => {
    // Каси дигар ҳисоботро иваз кард — сабти маҳаллӣ ба ҳолати КӮҲНА тааллуқ
    // дорад ва барқарорсозии он тағйироти ҳамкорро нест мекард.
    const key = draftKey({ reportId: "r-1" });
    saveDraft<Payload>(key, { worker_count: "12" }, 3);
    expect(loadDraft<Payload>(key, 4)).toBeNull();
  });

  it("ҳисоботи НАСОХТА версия надорад ва бе муқоиса хонда мешавад", () => {
    const key = draftKey({ project: "p-1", reportDate: "2026-08-03", shift: "day" });
    saveDraft<Payload>(key, { worker_count: "5" }, null);
    expect(loadDraft<Payload>(key, null)?.payload.worker_count).toBe("5");
  });

  it("схемаи КӮҲНА партофта мешавад ва сабт нест мешавад", () => {
    const key = draftKey({ reportId: "r-1" });
    window.localStorage.setItem(
      key,
      JSON.stringify({
        schema: DRAFT_SCHEMA_VERSION - 1,
        savedAt: Date.now(),
        rowVersion: 1,
        payload: { worker_count: "1" },
      })
    );
    expect(loadDraft<Payload>(key, 1)).toBeNull();
    expect(window.localStorage.getItem(key)).toBeNull();
  });

  it("сабти мӯҳлатгузашта партофта мешавад", () => {
    const key = draftKey({ reportId: "r-1" });
    saveDraft<Payload>(key, { worker_count: "12" }, 1);
    const future = Date.now() + DRAFT_TTL_MS + 1000;
    expect(loadDraft<Payload>(key, 1, future)).toBeNull();
  });

  it("JSON-и вайроншуда `null` медиҳад ва сабтро тоза мекунад", () => {
    const key = draftKey({ reportId: "r-1" });
    window.localStorage.setItem(key, "{ин JSON нест");
    expect(loadDraft<Payload>(key, 1)).toBeNull();
    expect(window.localStorage.getItem(key)).toBeNull();
  });

  it("хатои `localStorage` берун НАМЕБАРОЯД", () => {
    // Дар реҷаи private-и Safari навиштан `QuotaExceededError` мепартояд. Агар
    // он берун мебаромад, форма ҳангоми ҳар зарбаи клавиатура меафтод.
    const key = draftKey({ reportId: "r-1" });
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(saveDraft<Payload>(key, { worker_count: "12" }, 1)).toBe(false);
    spy.mockRestore();
  });
});

describe("dropDraft", () => {
  it("сабтро мебардорад", () => {
    const key = draftKey({ reportId: "r-1" });
    saveDraft<Payload>(key, { worker_count: "12" }, 1);
    dropDraft(key);
    expect(loadDraft<Payload>(key, 1)).toBeNull();
  });
});
