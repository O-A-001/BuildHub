// ТЕСТИ ҚАРОРДОДИ ҚАБАТИ САҲИФА (Phase 13).
//
// *** ЧАРО ИН ФАЙЛ БО `api-client/__tests__/contract.test.ts` ТАКРОР НЕСТ ***
// Он ҷо шакли ҶАВОБ ва роҳҳо санҷида мешаванд (типҳо ↔ serializer). Ин ҷо
// қабати НАМОИШ санҷида мешавад: оё ҳар навъи реестри Python дар мизи корӣ
// матн дорад ва оё калиди он АЙНАН ҳамон шаклро мегирад, ки backend дар
// `label_key` мефиристад. Ин ду камбудии ГУНОГУНанд:
//   * шакли нодурусти калид → корбар коди хом мебинад (§127);
//   * калиди набуда → сатр бе ном мемонад.
// Ҳеҷ кадоме дар тести `api-client` дида намешавад.
//
// Файли Python ҳамчун МАТН хонда мешавад — бе иҷро ва бе Django.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LOCALES, hasTranslation, translate } from "@buildhub/i18n";
import {
  APPROVAL_KIND_CODES,
  DOCUMENT_ERROR_CODES,
  DOCUMENT_EXPORT_COLUMNS,
  DOCUMENT_KIND_CODES,
} from "@buildhub/types";
import {
  DOCUMENT_PERMISSIONS,
  approvalKindKey,
  documentKindKey,
  documentModuleKey,
  exportColumnKey,
} from "../shared/constants";
import { DOCUMENT_SHARED_CSS } from "../shared/styles";

const HERE = dirname(fileURLToPath(import.meta.url));
/** `__tests__` → `documents` → `features` → `app` → `dashboard` → `apps` → `frontend` → реша. */
const REPO_ROOT = join(HERE, "..", "..", "..", "..", "..", "..", "..");

/**
 * Хатти навро ба шакли ЯГОНА меорад.
 *
 * Ҳамон сабаби `construction/__tests__/backendSource.ts`: git дар Windows
 * файлҳоро бо CRLF мебарорад ва лангари чандсатра дар як мошин сабз, дар
 * дигар СУРХ мешуд.
 */
function readSource(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

const REGISTRY = readSource(join(REPO_ROOT, "backend", "apps", "documents", "registry.py"));
const SERVICES_INBOX = readSource(
  join(REPO_ROOT, "backend", "apps", "documents", "services_inbox.py")
);
const PERMISSIONS = readSource(join(REPO_ROOT, "backend", "apps", "permissions", "constants.py"));
const SERVICES_EXPORT = readSource(
  join(REPO_ROOT, "backend", "apps", "documents", "services_export.py")
);

describe("қабати намоиш · калидҳои реестр", () => {
  it("қоидаи калиди навъ АЙНАН ҳамон қоидаи `registry._kind` аст", () => {
    expect(REGISTRY).toContain('_LABEL_PREFIX: Final = "documents.kinds."');
    expect(REGISTRY).toContain('label_key=f"{_LABEL_PREFIX}{code}.label"');
    for (const code of DOCUMENT_KIND_CODES) {
      expect(documentKindKey(code)).toBe(`documents.kinds.${code}.label`);
    }
  });

  it("қоидаи калиди навъи САБАД ҶУДОСТ ва бо `services_inbox` мувофиқ аст", () => {
    expect(SERVICES_INBOX).toContain('_LABEL_PREFIX: Final = "documents.approvals."');
    expect(approvalKindKey("purchase_request")).toBe("documents.approvals.purchase_request.label");
    // Ду реестр ду префикс доранд — омехтани онҳо навъи сабадро бе ном мемонд.
    expect(approvalKindKey("construction_document")).not.toBe(
      documentKindKey("construction_document")
    );
  });

  it("ҳар яке аз 25 навъ дар мизи корӣ дар ҳар се забон матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of DOCUMENT_KIND_CODES) {
        const key = documentKindKey(code);
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
        if (translate(locale, key) === key) missing.push(`${locale}: ${key} (коди хом)`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар яке аз ҳашт коди хато матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Set<string>();
      for (const code of DOCUMENT_ERROR_CODES) {
        const key = `documents.errors.${code}`;
        expect(hasTranslation(locale, key)).toBe(true);
        const message = translate(locale, key);
        expect(message).not.toBe(key);
        expect(seen.has(message)).toBe(false);
        seen.add(message);
      }
    }
  });
});

describe("қабати намоиш · содирот ва реестри сабад (W3-A)", () => {
  it("ҳар сутуни CSV матни намоишии худро дорад", () => {
    // Файл сарлавҳаи МОШИНХОН дорад (қарордоди устувори `services_export`),
    // вале саҳифа бояд ба одам бигӯяд, дар он чӣ мешавад.
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const column of DOCUMENT_EXPORT_COLUMNS) {
        const key = exportColumnKey(column);
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("маркери буридан бо константаи Python як хел аст", () => {
    // Ҳамон маркер дар `api-client` низ санҷида мешавад — ин ҷо мо тафтиш
    // мекунем, ки худи манбаи Python онро дар ДУ ҷо эълон мекунад: сарлавҳа ва
    // сатри охирини CSV.
    expect(SERVICES_EXPORT).toContain('TRUNCATION_MARKER: Final = "__truncated__"');
    expect(SERVICES_EXPORT).toContain("def _truncation_row(");
  });

  it("ҳар навъи САБАД дар мизи корӣ матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of APPROVAL_KIND_CODES) {
        const key = approvalKindKey(code);
        if (!hasTranslation(locale, key)) missing.push(`${locale}: ${key}`);
        if (translate(locale, key) === key) missing.push(`${locale}: ${key} (коди хом)`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("сабаби `not_delegatable` матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const key = "documents.delegationReason.not_delegatable";
      expect(hasTranslation(locale, key)).toBe(true);
      expect(translate(locale, key)).not.toBe(translate(locale, "documents.delegationReason.scope"));
    }
  });
});

describe("қабати намоиш · иҷозатҳо ва CSS", () => {
  it("ҳар коди иҷозати саҳифа дар реестри backend вуҷуд дорад", () => {
    const missing = Object.values(DOCUMENT_PERMISSIONS).filter(
      (code) => !PERMISSIONS.includes(`"${code}"`)
    );
    expect(missing).toEqual([]);
  });

  it("ҳар синфи CSS маҳз бо префикси `bhd-` оғоз мешавад", () => {
    // `bhc-`, `bhw-`, `bhx-`, `bhf-`, `bhsa-`, `bhin-` аллакай банданд ва
    // бархӯрди префикс саҳифаи домени дигарро бесадо иваз мекард.
    const classes = new Set(
      Array.from(DOCUMENT_SHARED_CSS.matchAll(/\.([a-z][a-z0-9-]*)/g)).map((m) => m[1] ?? "")
    );
    const foreign = [...classes].filter((name) => !name.startsWith("bhd-"));
    expect(foreign).toEqual([]);
  });

  it("модулҳои филтр калиди худро доранд", () => {
    expect(documentModuleKey("construction")).toBe("documents.modules.construction");
    for (const locale of LOCALES) {
      expect(hasTranslation(locale, documentModuleKey("construction"))).toBe(true);
    }
  });
});
