// Parity ва FALLBACK-и луғати ЖУРНАЛИ АУДИТ.
//
// Ҳамон услуби `integrations/__tests__/parity.test.ts`: рӯйхатҳои лангар ДАСТӢ
// навишта шудаанд. Агар онҳо аз худи луғат сохта мешуданд, тест ҳамеша сабз
// мешуд ва калиди фаромӯшшударо ҳеҷ гоҳ ошкор намекард.
//
// *** ЧАРО РӮЙХАТИ ПУРРАИ 533 КОД ИН ҶО НЕСТ ***
// Он дар `backend/apps/audit/actions.py` зиндагӣ мекунад ва
// `backend/tests/test_audit_actions.py` ҳамон файлро бо ҲАМИН луғат муқоиса
// мекунад (объект ба объект, феъл ба феъл). Нусхаи сеюми рӯйхат дар ин ҷо як
// манбаи ҳақиқати иловагӣ месохт — маҳз он чизе, ки реестр барои бартараф
// кардани он навишта шуд.
//
// Гейти АСЛИИ ин файл дигар аст: ёвар набояд ҲЕҶ ГОҲ калиди хом баргардонад.

import { describe, expect, it } from "vitest";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  auditActionLabel,
  auditActionPhrases,
  auditMessages,
  auditModuleName,
  auditModules,
  auditNamespaces,
  auditObjects,
  auditVerbs,
  mergeAuditNamespaces,
  splitAuditAction,
} from "../index";
import type { AuditNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = ["actions", "objects", "verbs", "modules"];

/** Кадом namespace кадом префиксро СОҲИБӢ мекунад. */
const NAMESPACE_PREFIXES: Record<string, string> = {
  actions: "audit.action.",
  objects: "audit.object.",
  verbs: "audit.verb.",
  modules: "audit.module.",
};

/**
 * Ҳаҷми ЧЕНШУДАи ҳар қабат. Рақам лангар аст: агар касе луғатро кӯтоҳ кунад,
 * тест бояд онро гӯяд, на хомӯшона гузарад.
 */
// `verbs` 207 -> 208: феъли `transferred` барои аудити ИНТИҚОЛИ анбор
// илова шуд. Интиқол ягона амалиётест, ки миқдорро аз як анбор ба анбори
// дигар мебарад, ва то он ислоҳ ҳеҷ сатри аудит намесохт — «мол гум шуд»
// бе ҳеҷ пайраҳа мемонд. Лангари backend (`test_audit_actions.py`) низ
// 533 -> 534 шуд; ин ду рақам бояд ҲАМЕША якҷоя ҳаракат кунанд.
// `objects` 159 -> 160: объекти `construction_role_assignment`. Таъиноти
// нақши лоиҳа то ҳол ҳеҷ API надошт ва ҳеҷ сатри аудит намесохт, дар ҳоле
// ки маҳз ҳамон ҷадвал муайян мекунад, ки корбар кадом лоиҳаҳоро мебинад.
// Феълҳо (`created`/`removed`/`updated`) аллакай буданд, бинобар ин `verbs`
// ҳамон 209 монд. Лангари backend (`test_audit_actions.py`) 535/159 -> 538/160
// шуд; ин рақамҳо бояд ҲАМЕША якҷоя ҳаракат кунанд.
const EXPECTED_SIZES = { actions: 110, objects: 160, verbs: 209, modules: 17 };

/** Кодҳое, ки шакли сепорчагӣ доранд — ҳамон 15 ҳолати реестр. */
const THREE_PART_CODES = [
  "integration.webhook.create",
  "integration.api_key.revoke",
  "public_site.inquiry.created",
  "documents.approval_delegation.created",
  "procurement.approval.decided",
];

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати аудит · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(auditNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳаҷми ҳар қабат ҳамон аст, ки ченкунӣ нишон дод", () => {
    expect({
      actions: Object.keys(auditActionPhrases.tg).length,
      objects: Object.keys(auditObjects.tg).length,
      verbs: Object.keys(auditVerbs.tg).length,
      modules: Object.keys(auditModules.tg).length,
    }).toEqual(EXPECTED_SIZES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of auditNamespaces) {
      const prefix = NAMESPACE_PREFIXES[name];
      for (const key of Object.keys((namespace as AuditNamespace).tg)) {
        if (!key.startsWith(prefix)) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(auditMessages.tg).sort();
    expect(Object.keys(auditMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(auditMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(auditMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: AuditNamespace = {
      tg: { "audit.verb.dup": "як" },
      ru: { "audit.verb.dup": "один" },
      en: { "audit.verb.dup": "one" },
    };
    const second: AuditNamespace = {
      tg: { "audit.verb.dup": "ду" },
      ru: { "audit.verb.dup": "два" },
      en: { "audit.verb.dup": "two" },
    };
    expect(() =>
      mergeAuditNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/audit\.verb\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("audit");
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(auditMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});

// =============================================================================
// 2. Тақсими код
// =============================================================================

describe("луғати аудит · тақсими код", () => {
  it("порчаи ОХИРИН феъл аст — коди сепорчагӣ объекти дупорчагӣ дорад", () => {
    expect(splitAuditAction("crm_contact.created")).toEqual(["crm_contact", "created"]);
    expect(splitAuditAction("integration.webhook.create")).toEqual([
      "integration.webhook",
      "create",
    ]);
  });

  it("коди бе нуқта феъл надорад", () => {
    expect(splitAuditAction("standalone")).toEqual(["standalone", ""]);
  });

  it("ҳар коди сепорчагӣ дар ҳар се забон матни таркибӣ мегирад", () => {
    const raw: string[] = [];
    for (const locale of LOCALES) {
      for (const code of THREE_PART_CODES) {
        const label = auditActionLabel(locale, code);
        if (label.includes("audit.") || label === code) raw.push(`${locale}: ${code} -> ${label}`);
      }
    }
    expect(raw).toEqual([]);
  });
});

// =============================================================================
// 3. Се қабати fallback
// =============================================================================

describe("тамғаи амали аудит · се қабат", () => {
  it("қабати 1 — ибораи ПУРРА, на таркиб", () => {
    expect(auditActionLabel("tg", "crm_contact.created")).toBe("Тамос сохта шуд");
    expect(auditActionLabel("ru", "crm_contact.created")).toBe("Контакт создан");
    expect(auditActionLabel("en", "crm_contact.created")).toBe("Contact created");
  });

  it("қабати 1 — русӣ ҷинсро риоя мекунад (ҷамъоварии содда инро карда наметавонад)", () => {
    // «Задача создана» ↔ «Документ создан» — ҳамон феъл, ду шакл.
    expect(auditActionLabel("ru", "construction_task.created")).toBe(
      "Строительная задача создана"
    );
    expect(auditActionLabel("ru", "construction_document.created")).toBe(
      "Строительный документ создан"
    );
  });

  it("қабати 2 — коди БЕ ибораи пурра аз «объект + феъл» сохта мешавад", () => {
    // `crm_contact.merged` дар қабати 1 НЕСТ, вале ҳарду ҷузъ маълуманд.
    expect(auditActionLabel("tg", "crm_contact.merged")).toBe("Тамос: якҷоя кардан");
    expect(auditActionLabel("ru", "crm_contact.merged")).toBe("Контакт: объединение");
    expect(auditActionLabel("en", "crm_contact.merged")).toBe("Contact: merged");
  });

  it("қабати 2 — шакли РУСӢ бетараф аст, пас ҷинс ҳеҷ гоҳ хато намедиҳад", () => {
    // Ҳарду сатр ҳамон феълро доранд ва ҳарду ГРАММАТИКӢ дурустанд.
    expect(auditActionLabel("ru", "construction_task.moved")).toBe(
      "Строительная задача: перемещение"
    );
    expect(auditActionLabel("ru", "construction_document.issued")).toBe(
      "Строительный документ: выпуск"
    );
  });

  it("қабати 2 — ЯК ҷузъи ношинос сатрро вайрон намекунад", () => {
    expect(auditActionLabel("tg", "crm_contact.exploded")).toBe("Тамос: exploded");
    expect(auditActionLabel("en", "zzz_widget.created")).toBe("Zzz widget: created");
  });

  it("қабати 3 — коди ТАМОМАН номаълум матни фаҳмо мегирад, на калиди хом", () => {
    for (const locale of LOCALES) {
      expect(auditActionLabel(locale, "zzz_widget.exploded")).toBe("Zzz widget exploded");
    }
  });

  it("КОНТРОЛИ МАНФӢ — `translate()` дар ҳамон ҳолат калиди хом медиҳад", () => {
    // Маҳз ин фарқ сабаби мавҷудияти `auditActionLabel` аст. Агар рӯзе
    // `translate()` fallback гирад, ин тасдиқ месӯзад ва касе ёварро
    // «содда» намекунад.
    for (const locale of LOCALES) {
      expect(translate(locale, "audit.action.zzz_widget.exploded")).toBe(
        "audit.action.zzz_widget.exploded"
      );
    }
  });

  it("ҳеҷ тамға ҳеҷ гоҳ ба калиди хом монанд нест", () => {
    const suspicious: string[] = [];
    const codes = [
      ...Object.keys(auditActionPhrases.tg).map((key) => key.replace("audit.action.", "")),
      "zzz_widget.exploded",
      "crm_contact.exploded",
      "standalone",
      "",
    ];
    for (const locale of LOCALES) {
      for (const code of codes) {
        const label = auditActionLabel(locale, code);
        if (label.startsWith("audit.")) suspicious.push(`${locale}: ${code} -> ${label}`);
      }
    }
    expect(suspicious).toEqual([]);
  });

  it("коди холӣ сатри холӣ медиҳад (ҳолати «филтр гузошта нашуд»)", () => {
    expect(auditActionLabel("tg", "")).toBe("");
  });
});

// =============================================================================
// 4. Номи модул
// =============================================================================

describe("номи модули аудит", () => {
  it("ҳар модули эълоншуда дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const key of Object.keys(auditModules[locale])) {
        const code = key.replace("audit.module.", "");
        if (auditModuleName(locale, code) === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("гурӯҳи кодҳои НОМАЪЛУМ ном дорад — вагарна сарлавҳаи холӣ мешуд", () => {
    expect(auditModuleName("tg", "unknown")).toBe("Амалҳои номаълум");
    expect(auditModuleName("ru", "unknown")).toBe("Неизвестные действия");
    expect(auditModuleName("en", "unknown")).toBe("Unknown actions");
  });

  it("модули ношинос низ матн мегирад, на калид", () => {
    const label = auditModuleName("tg", "brand_new_domain");
    expect(label).toBe("Brand new domain");
    expect(label.startsWith("audit.")).toBe(false);
  });
});

// =============================================================================
// 5. Контроли манфӣ — тест воқеан чизеро месанҷад
// =============================================================================

describe("луғати аудит · контроли манфӣ", () => {
  it("луғати нопурра гейти parity-ро МЕСӮЗОНАД", () => {
    const broken: Record<Locale, Record<string, string>> = {
      tg: { "audit.verb.created": "сохтан", "audit.verb.updated": "навсозӣ" },
      ru: { "audit.verb.created": "создание" },
      en: { "audit.verb.created": "created", "audit.verb.updated": "updated" },
    };
    const tg = Object.keys(broken.tg).sort();
    expect(Object.keys(broken.ru).sort()).not.toEqual(tg);
  });

  it("татбиқи СОДДАЛАВҲАНА бо `translate()` матни бадтар медиҳад", () => {
    // Ҳамон коде, ки ёвар «Zzz widget exploded» месозад.
    const naive = translate("tg", "audit.action.zzz_widget.exploded");
    const helper = auditActionLabel("tg", "zzz_widget.exploded");
    expect(naive).not.toBe(helper);
    expect(naive.length).toBeGreaterThan("zzz_widget.exploded".length);
  });
});
