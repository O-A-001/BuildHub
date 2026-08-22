// Parity-и луғати МАРКАЗИ ОГОҲИНОМА (Phase 14).
//
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// Рӯйхати каналҳо ва кодҳои хато ин ҷо ТАКРОР НАМЕШАВАНД: онҳо аллакай дар
// `@buildhub/types` собити санҷидашуда доранд (`NOTIFICATION_CHANNEL_CODES`,
// `NOTIFICATION_ERROR_CODES`), ва тести қарордоди
// `packages/api-client/src/notifications/__tests__/contract.test.ts` ҳамон
// собитҳоро бо худи Python муқоиса мекунад. Такрори сеюм дар ин ҷо як манбаи
// ҳақиқати иловагӣ месохт.

import { describe, expect, it } from "vitest";

import {
  MESSAGE_BULK_OUTCOMES,
  NOTIFICATION_CHANNEL_CODES,
  NOTIFICATION_ERROR_CODES,
  notificationChannelLabelKey,
} from "@buildhub/types";

import { DOMAIN_DICTIONARIES, LOCALES, translate } from "../../index";
import {
  mergeNotificationsNamespaces,
  notificationChannelHint,
  notificationChannelName,
  notificationEventTitle,
  notificationsErrorMessage,
  notificationsMessages,
  notificationsNamespaces,
} from "../index";
import type { NotificationsNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = [
  "common",
  "errors",
  "channels",
  "events",
  "list",
  "settings",
  "bulk",
  "unsubscribe",
];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 *
 * ЭҲТИЁТ: `notifications.channel.` ва `notifications.channels.` ду префикси
 * ҶУДОанд (нуқтаи охир онҳоро аз ҳам ҷудо мекунад) ва ҳарду ба ҳамон як
 * namespace тааллуқ доранд — якум қарордоди BACKEND аст, дуюм матни худи UI.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: ["notifications.common.", "notifications.nav."],
  errors: ["notifications.errors."],
  channels: ["notifications.channel.", "notifications.channels."],
  events: ["notifications.event."],
  list: ["notifications.list."],
  settings: ["notifications.settings.", "notifications.quietHours."],
  bulk: ["notifications.bulk."],
  unsubscribe: ["notifications.unsubscribe."],
};

/** Кодҳои умумии транспорт, ки саҳифаҳои модул ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "business_rule_violation",
  "permission_denied",
  "not_found",
  "validation_error",
  "rate_limited",
  "unknown",
];

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати огоҳинома · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(notificationsNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of notificationsNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys((namespace as NotificationsNamespace).tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(notificationsMessages.tg).sort();
    expect(Object.keys(notificationsMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(notificationsMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(notificationsMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        // Матнҳои таркибӣ аз ҶУЗЪҲО сохта мешаванд — шаблони `{name}` манъ аст.
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: NotificationsNamespace = {
      tg: { "notifications.common.dup": "як" },
      ru: { "notifications.common.dup": "один" },
      en: { "notifications.common.dup": "one" },
    };
    const second: NotificationsNamespace = {
      tg: { "notifications.common.dup": "ду" },
      ru: { "notifications.common.dup": "два" },
      en: { "notifications.common.dup": "two" },
    };
    expect(() =>
      mergeNotificationsNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/notifications\.common\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("notifications");
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(notificationsMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });

  it("ҳеҷ калиди ин домен калиди домени дигарро такрор намекунад", () => {
    // `customerPortal.notifications.*` ва `notifications.*` ду луғати ҶУДОанд.
    // Агар калиди ҳамном пайдо мешуд, як домен матни домени дигарро хомӯшона
    // мепӯшонд — `mergeDomains` охирин луғатро болои қаблӣ мегузорад.
    const foreign = Object.keys(notificationsMessages.tg).filter(
      (key) => !key.startsWith("notifications.")
    );
    expect(foreign).toEqual([]);
  });
});

// =============================================================================
// 2. Реестри каналҳо — қарордоди `name_key`
// =============================================================================

describe("луғати огоҳинома · каналҳо", () => {
  it("ҳар канали реестр дар ҳар се забон НОМ дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of NOTIFICATION_CHANNEL_CODES) {
        // Fallback ХУДИ кодро бармегардонад — маҳз он ҳолатро мегирем.
        if (notificationChannelName(locale, code) === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("калиди луғат АЙНАН ҳамон `name_key`-и backend аст", () => {
    // Агар шакли калид фарқ кунад, `name_key`-и ҷавоби сервер ба ҳеҷ тарҷума
    // намерасад ва корбар коди хомро мебинад (§127).
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of NOTIFICATION_CHANNEL_CODES) {
        const key = notificationChannelLabelKey(code);
        if (notificationsMessages[locale][key] === undefined) missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("номи ҳар канал дар доираи як забон ЯГОНА аст", () => {
    for (const locale of LOCALES) {
      const names = NOTIFICATION_CHANNEL_CODES.map((code) => notificationChannelName(locale, code));
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("ҳар канал тавсифи кӯтоҳ дорад ва коди ношинос сатри холӣ медиҳад", () => {
    for (const locale of LOCALES) {
      for (const code of NOTIFICATION_CHANNEL_CODES) {
        expect(notificationChannelHint(locale, code)).not.toBe("");
      }
      expect(notificationChannelHint(locale, "telegram")).toBe("");
    }
  });

  it("СЕ сабаби хомӯшии канал матни ҶУДО доранд", () => {
    // Ин ҳастаи мавҷ аст: `demo` (провайдер васл нашуд), `unavailable` (сервер
    // ошкоро гуфт «кор намекунад») ва `unknown` (реестр умуман дастрас нест) се
    // ҳолати гуногунанд ва маъмур бояд бидонад, кадомашро ислоҳ кунад.
    for (const locale of LOCALES) {
      const demo = notificationsMessages[locale]["notifications.channels.demoHint"];
      const unavailable = notificationsMessages[locale]["notifications.channels.unavailableHint"];
      const unknown = notificationsMessages[locale]["notifications.channels.unknownHint"];
      expect(new Set([demo, unavailable, unknown]).size).toBe(3);
    }
  });
});

// =============================================================================
// 3. Хатоҳо
// =============================================================================

describe("луғати огоҳинома · хатоҳо", () => {
  it("ҳар нӯҳ коди домен матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const code of NOTIFICATION_ERROR_CODES) {
        const message = notificationsErrorMessage(locale, code);
        expect(message).not.toBe(notificationsMessages[locale]["notifications.errors.unknown"]);
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, code);
      }
    }
  });

  it("кодҳои умумии транспорт низ матн доранд", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of SHARED_ERROR_CODES) {
        if (notificationsMessages[locale][`notifications.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("коди ношинос ба паёми умумӣ меафтад, на ба худи код ва на ба сатри холӣ", () => {
    for (const locale of LOCALES) {
      const message = notificationsErrorMessage(locale, "hech_kadom_code");
      expect(message).toBe(notificationsMessages[locale]["notifications.errors.unknown"]);
      expect(message).not.toBe("");
      expect(message).not.toBe("hech_kadom_code");
    }
  });

  it("fallback-и ошкор бартарӣ дорад, вале ҳеҷ гоҳ коди хомро намегузорад", () => {
    for (const locale of LOCALES) {
      expect(notificationsErrorMessage(locale, "hech_chiz", "Матни худӣ")).toBe("Матни худӣ");
      // Коди ШИНОХТА бошад ҳамеша матни ХУДРО мегирад, на fallback-ро.
      expect(notificationsErrorMessage(locale, "message_quiet_hours", "Матни худӣ")).not.toBe(
        "Матни худӣ"
      );
    }
  });

  it("«канал кор намекунад» ва «розигӣ нест» ду матни ҶУДО доранд", () => {
    // Якум камбудии НАСБ аст (маъмур провайдер васл кунад), дуюм манъи
    // ҲУҚУҚИСТ (гиранда розигӣ надодааст). Матни умумӣ корбарро маҷбур мекард,
    // ки ҳарду роҳро бесамар кӯшад.
    for (const locale of LOCALES) {
      expect(notificationsErrorMessage(locale, "message_channel_unavailable")).not.toBe(
        notificationsErrorMessage(locale, "message_consent_required")
      );
    }
  });
});

// =============================================================================
// 4. Эълони ОММАВӢ — ваъдаи дурӯғ дар МАТН низ манъ аст
// =============================================================================

describe("луғати огоҳинома · эълони оммавӣ", () => {
  it("ҳар чор натиҷаи `Outcome` матни ҶУДО дорад ва «номаълум» алоҳида аст", () => {
    // Коди нави backend саҳифаро намешиканад: он ба `outcome.unknown` меафтад.
    // Вале ҳамон матн ба яке аз чор ҳолати ШИНОХТА расида наметавонад, вагарна
    // корбар «баста шуд»-ро аз «намедонем» фарқ карда наметавонист.
    for (const locale of LOCALES) {
      const known = MESSAGE_BULK_OUTCOMES.map(
        (code) => notificationsMessages[locale][`notifications.bulk.outcome.${code}`]
      );
      expect(known.filter((value) => value === undefined)).toEqual([]);
      expect(new Set(known).size).toBe(known.length);
      expect(known).not.toContain(
        notificationsMessages[locale]["notifications.bulk.outcome.unknown"]
      );
    }
  });

  it("сатри «сатр сохта шуд» ва сатри «расид» ҲАРГИЗ як матн нестанд", () => {
    // Ҳастаи ин мавҷ: партия сатр месозад, на кафолати таҳвил. Агар ин ду матн
    // як шаванд, саҳифа маҳз ҳамон ваъдаи дурӯғро медиҳад, ки backend онро дар
    // docstring-и `services_bulk` манъ мекунад.
    for (const locale of LOCALES) {
      expect(notificationsMessages[locale]["notifications.bulk.preview.willSend"]).not.toBe(
        notificationsMessages[locale]["notifications.bulk.delivery.noGuarantee"]
      );
      expect(notificationsMessages[locale]["notifications.bulk.preview.willSendHint"]).not.toBe("");
      expect(notificationsMessages[locale]["notifications.bulk.delivery.noGuarantee"]).not.toBe("");
    }
  });

  it("СЕ ҳолати канал дар ин саҳифа низ матни ҶУДО доранд", () => {
    // Ҳамон қоидаи саҳифаи танзимот: `demo` (провайдер васл нашуд),
    // `unavailable` (муҳит) ва `unknown` (мо намедонем) се роҳи ҳалли гуногун
    // доранд ва матни умумӣ корбарро гумроҳ мекард.
    for (const locale of LOCALES) {
      const demo = notificationsMessages[locale]["notifications.bulk.delivery.demo"];
      const unavailable = notificationsMessages[locale]["notifications.bulk.delivery.unavailable"];
      const unknown = notificationsMessages[locale]["notifications.bulk.delivery.unknown"];
      expect(new Set([demo, unavailable, unknown]).size).toBe(3);
    }
  });

  it("банди навигатсия матн дорад ва он аз банди рӯйхат фарқ мекунад", () => {
    for (const locale of LOCALES) {
      const announcement = notificationsMessages[locale]["notifications.nav.announcement"];
      expect(announcement).not.toBeUndefined();
      expect(announcement).not.toBe(notificationsMessages[locale]["notifications.nav.list"]);
    }
  });
});

// =============================================================================
// Номи РӮЙДОД (`notifications.event.*`)
// =============================================================================

/**
 * Рӯйдодҳое, ки backend ҳамчун сарлавҳаи ПУХТА дар база нигоҳ медорад.
 *
 * Рӯйхат аз ду реестри backend гирифта шудааст ва ҲАМОН тартибро дорад:
 * `apps/subscriptions/notifications.py::EVENT_TITLES` (10) ва
 * `apps/finance/notifications.py::EVENT_LABELS` (14). Рӯзе, ки backend
 * рӯйдоди нав илова кунад, ин рӯйхат бояд ҳамроҳаш калон шавад — вагарна
 * корбари русзабон боз матни тоҷикӣ мегирад.
 */
const BAKED_TITLE_EVENTS = [
  "saas.trial_ending",
  "saas.trial_expired",
  "saas.payment_due",
  "saas.payment_failed",
  "saas.plan_changed",
  "saas.limit_80",
  "saas.limit_100",
  "saas.company_suspended",
  "saas.company_reactivated",
  "saas.invoice_issued",
  "finance.budget.approval_required",
  "finance.budget.approved",
  "finance.budget.rejected",
  "finance.budget.threshold_exceeded",
  "finance.contract.approval_required",
  "finance.contract.approved",
  "finance.invoice.approval_required",
  "finance.invoice.approved",
  "finance.invoice.rejected",
  "finance.invoice.overdue",
  "finance.payment.recorded",
  "finance.forecast.overrun",
  "finance.change_order.approval_required",
  "finance.change_order.approved",
];

describe("луғати огоҳинома · номи рӯйдод", () => {
  it("ҳар рӯйдоди реестри backend дар ҲАР СЕ забон матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const event of BAKED_TITLE_EVENTS) {
        const key = `notifications.event.${event}`;
        const text = notificationsMessages[locale][key];
        if (text === undefined || text.trim() === "") missing.push(`${locale}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("матни рӯйдод дар се забон ФАРҚ мекунад — ин маҳз камбудии ислоҳшуда аст", () => {
    // Пеш аз ин мавҷ ҳар се забон ЯК сатри тоҷикиро аз `title`-и сервер
    // мегирифтанд. Агар се забон боз як хел шаванд, тарҷума нашудааст.
    const identical: string[] = [];
    for (const event of BAKED_TITLE_EVENTS) {
      const key = `notifications.event.${event}`;
      const texts = LOCALES.map((locale) => notificationsMessages[locale][key]);
      if (new Set(texts).size !== LOCALES.length) identical.push(event);
    }
    expect(identical).toEqual([]);
  });

  it("рӯйдоди шинос `title`-и ЯКзабонаи серверро иваз мекунад", () => {
    const baked = "Ҳисобномаи нав бароварда шуд";
    expect(notificationEventTitle("ru", "saas.invoice_issued", baked)).toBe(
      "Выставлен новый счёт"
    );
    expect(notificationEventTitle("en", "saas.invoice_issued", baked)).toBe(
      "A new invoice was issued"
    );
    // Тоҷикӣ ҳамон маъно мемонад, вале акнун аз ЛУҒАТ меояд, на аз база.
    expect(notificationEventTitle("tg", "saas.invoice_issued", baked)).toBe(baked);
  });

  it("рӯйдоди НОШИНОС `title`-и серверро нигоҳ медорад, на коди хомро", () => {
    // `construction.document.approved` маълумоти сатрро ба сарлавҳа медӯзад;
    // калиди статикӣ номи ҳуҷҷатро гум мекард, бинобар ин fallback ҚАСДАН аст.
    const withData = "Ҳуҷҷат тасдиқ шуд: QA-DOC-1787220697 — Нақшаи ошёнаи 1";
    for (const locale of LOCALES) {
      const shown = notificationEventTitle(locale, "construction.document.approved", withData);
      expect(shown).toBe(withData);
      expect(shown).not.toBe("construction.document.approved");
    }
  });

  it("на коди хом ва на калиди хом ҳеҷ гоҳ ба экран намебарояд", () => {
    for (const locale of LOCALES) {
      // Сервер сатри холӣ дод ва рӯйдод ношинос аст -> матни захиравии
      // даъваткунанда, на калид.
      expect(notificationEventTitle(locale, "totally.unknown.event", "", "—")).toBe("—");
      // Рӯйдоди шинос бо `title`-и холӣ ҳамоно тарҷума мегирад.
      expect(notificationEventTitle(locale, "saas.limit_100", "")).not.toBe("");
      expect(notificationEventTitle(locale, "saas.limit_100", "")).not.toContain(
        "notifications.event."
      );
    }
  });
});
