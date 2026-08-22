// Занҷири боркунии далел: presign -> PUT -> complete.
//
// *** ЧАРО ИН ТЕСТ МАНБАЪРО МЕХОНАД ***
// Камбудӣ дар ЗАНҶИР буд, на дар функсия: ҳарду саҳифаи dashboard `PUT`-ро
// ШАРТӢ иҷро мекарданд (`if (ticket !== null) …`), вале `complete/`-ро
// БЕШАРТ. Дар натиҷа ҳангоми ҷавоби нофаҳмои presign сатри далел ҳамчун
// ПУРРА эълон мешуд, дар ҳоле ки ягон байт нарафта буд — гум шудани ХОМӮШИ
// маълумот, ки ҳеҷ гейт онро намедид.
//
// Ин занҷир дар `page.tsx`-и Next аст ва seam-и тазриқи `api` надорад, пас
// онро ҳамчун компонент ҷудо санҷидан мумкин нест. Хондани манбаъ дар ҳамин
// repo намунаи ҶОРӢ аст (`packages/api-client/src/construction/__tests__/contract.test.ts`
// худи коди Python-и backend-ро мехонад) — гейт маҳз ба сатре мебандад, ки
// камбудӣ дар он буд.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  QualityUploadTicketError,
  readTicket,
  requireTicket,
} from "../upload";

const HERE = dirname(fileURLToPath(import.meta.url));
const APP_ROOT = resolve(HERE, "../../../..");

/** Саҳифаҳое, ки занҷири «presign -> PUT -> complete»-ро иҷро мекунанд. */
const UPLOAD_PAGES = [
  "(protected)/construction/defects/[defectId]/page.tsx",
  "(protected)/construction/inspections/[inspectionId]/page.tsx",
] as const;

function pageSource(rel: string): string {
  return readFileSync(resolve(APP_ROOT, rel), "utf8");
}

describe("requireTicket", () => {
  it("пайванди дурустро бармегардонад", () => {
    const ticket = requireTicket({
      method: "PUT",
      url: "https://storage.example/obj",
      headers: { "Content-Type": "image/png" },
    });
    expect(ticket.url).toBe("https://storage.example/obj");
    expect(ticket.method).toBe("PUT");
  });

  it("бе `url` хатои ОШКОР медиҳад, на `null`-и хомӯш", () => {
    expect(readTicket({ method: "PUT" })).toBeNull();
    expect(() => requireTicket({ method: "PUT" })).toThrow(QualityUploadTicketError);
    expect(() => requireTicket(null)).toThrow(QualityUploadTicketError);
    expect(() => requireTicket({ url: "" })).toThrow(QualityUploadTicketError);
  });
});

describe("занҷири боркунии далел дар саҳифаҳои dashboard", () => {
  for (const rel of UPLOAD_PAGES) {
    it(`${rel} — \`complete\` пас аз PUT-и ШАРТӢ иҷро намешавад`, () => {
      const source = pageSource(rel);

      // Маҳз ҳамин шакл камбудиро месохт: PUT шартӣ, complete бешарт.
      expect(source).not.toMatch(/if\s*\(\s*ticket\s*!==\s*null\s*\)\s*await\s+putPresigned/);
      // Ва ҳеҷ роҳи дигари «пайванд набошад ҳам давом медиҳем».
      expect(source).not.toContain("readTicket(");
      expect(source).toContain("requireTicket(");
    });
  }
});
