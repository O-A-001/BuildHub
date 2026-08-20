// Parity-и луғати МАРКАЗИ ИНТЕГРАТСИЯ (Phase 12).
//
// Ҳамаи рӯйхатҳои зер ДАСТӢ навишта шудаанд (дарси Phase 4.5): агар онҳо аз
// худи луғат сохта мешуданд, тест ҳамеша сабз мешуд ва калиди фаромӯшшударо
// ҳеҷ гоҳ ошкор намекард. Сарчашмаи ҳар рӯйхат нишон дода шудааст.
//
// Рӯйхати 144 рӯйдод ва 12 доира ин ҷо ТАКРОР НАМЕШАВАД: онҳо аллакай дар
// `@buildhub/types` собити санҷидашуда доранд, ва тести қарордоди
// `packages/api-client/src/integrations/__tests__/contract.test.ts` ҳамон
// собитро бо худи Python муқоиса мекунад. Такрори сеюм дар ин ҷо як манбаи
// ҳақиқати иловагӣ месохт.

import { describe, expect, it } from "vitest";

import {
  INTEGRATION_ERROR_CODES,
  INTEGRATION_SCOPE_CODES,
  WEBHOOK_DELIVERY_STATUSES,
  WEBHOOK_ENDPOINT_STATUSES,
  WEBHOOK_EVENT_CODES,
  WEBHOOK_EVENT_DOMAINS,
  WEBHOOK_FORBID_REASONS,
  API_KEY_STATUSES,
} from "@buildhub/types";

import { DOMAIN_DICTIONARIES, LOCALES, translate, type Locale } from "../../index";
import {
  integrationEventName,
  integrationScopeName,
  integrationsErrorMessage,
  integrationsMessages,
  integrationsNamespaces,
  mergeIntegrationsNamespaces,
  webhookUrlReasonMessage,
} from "../index";
import type { IntegrationsNamespace } from "../types";

/** Тартиби namespace-ҳо — тағйири он бояд ошкор бошад. */
const NAMESPACE_NAMES = [
  "common",
  "errors",
  "scopes",
  "events",
  "apiKeys",
  "apiKeyStatus",
  "webhooks",
  "webhookStatus",
  "deliveries",
  "urlReasons",
  "eventDomains",
  "providers",
  "docs",
];

/**
 * Кадом namespace кадом префиксро СОҲИБӢ мекунад.
 *
 * Ин ҷадвал сарҳади файлҳоро месозад: калиди нав ба ҷои «дилхоҳ» намеафтад ва
 * ду агент дар як префикс бархӯрд намекунанд.
 */
const NAMESPACE_PREFIXES: Record<string, string[]> = {
  common: [
    "integrations.common.",
    "integrations.nav.",
    "integrations.group.",
    "integrations.overview.",
    "integrations.attention.",
    "integrations.attentionSeverity.",
  ],
  errors: ["integrations.errors."],
  scopes: ["integrations.scopes.", "integrations.scopeModule."],
  events: ["integrations.events."],
  apiKeys: ["integrations.apiKeys."],
  apiKeyStatus: ["integrations.apiKeyStatus."],
  webhooks: ["integrations.webhooks."],
  webhookStatus: ["integrations.webhookStatus."],
  deliveries: ["integrations.deliveries.", "integrations.deliveryStatus."],
  urlReasons: ["integrations.urlReason."],
  eventDomains: ["integrations.eventDomain."],
  providers: [
    "integrations.provider.",
    "integrations.providerKind.",
    "integrations.capability.",
    "integrations.connections.",
    "integrations.connectionStatus.",
    "integrations.connectionReason.",
  ],
  docs: ["integrations.docs."],
};

/** Кодҳои умумии транспорт, ки саҳифаҳои модул ҳар рӯз мебинанд. */
const SHARED_ERROR_CODES = [
  "stale_version",
  "expected_version_required",
  "idempotency_key_missing",
  "permission_denied",
  "not_found",
  "validation_error",
  "rate_limited",
  "unknown",
];

/** Кодҳои Phase 11, ки дарвозаи план тавассути онҳо кор мекунад. */
const PLAN_GATE_ERROR_CODES = ["feature_not_available", "subscription_required"];

// =============================================================================
// 1. Сохт
// =============================================================================

describe("луғати интегратсия · сохт", () => {
  it("тартиби namespace-ҳо тағйир наёфтааст", () => {
    expect(integrationsNamespaces.map(([name]) => name)).toEqual(NAMESPACE_NAMES);
  });

  it("ҳар калид маҳз ба namespace-и соҳиби префикси худ тааллуқ дорад", () => {
    const foreign: string[] = [];
    for (const [name, namespace] of integrationsNamespaces) {
      const prefixes = NAMESPACE_PREFIXES[name] ?? [];
      for (const key of Object.keys((namespace as IntegrationsNamespace).tg)) {
        if (!prefixes.some((prefix) => key.startsWith(prefix))) foreign.push(`${name}: ${key}`);
      }
    }
    expect(foreign).toEqual([]);
  });

  it("ҳар се забон АЙНАН ҳамон калидҳоро доранд", () => {
    const tg = Object.keys(integrationsMessages.tg).sort();
    expect(Object.keys(integrationsMessages.ru).sort()).toEqual(tg);
    expect(Object.keys(integrationsMessages.en).sort()).toEqual(tg);
  });

  it("ҳеҷ матн холӣ нест ва ҳеҷ placeholder надорад", () => {
    const bad: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(integrationsMessages[locale])) {
        if (value.trim() === "") bad.push(`${locale}: ${key} (холӣ)`);
        // Матнҳои таркибӣ аз ҶУЗЪҲО сохта мешаванд — шаблони `{name}` манъ аст.
        if (/\{[a-zA-Z_]+\}/.test(value)) bad.push(`${locale}: ${key} (placeholder)`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("бархӯрди калид байни namespace-ҳо `Error` мепартояд", () => {
    const first: IntegrationsNamespace = {
      tg: { "integrations.common.dup": "як" },
      ru: { "integrations.common.dup": "один" },
      en: { "integrations.common.dup": "one" },
    };
    const second: IntegrationsNamespace = {
      tg: { "integrations.common.dup": "ду" },
      ru: { "integrations.common.dup": "два" },
      en: { "integrations.common.dup": "two" },
    };
    expect(() =>
      mergeIntegrationsNamespaces(
        [
          ["first", first],
          ["second", second],
        ],
        "tg"
      )
    ).toThrow(/integrations\.common\.dup/);
  });

  it("домен дар реестри умумӣ сабт шудааст ва аз `translate()` мегузарад", () => {
    expect(DOMAIN_DICTIONARIES.map(([name]) => name)).toContain("integrations");
    const unreachable: string[] = [];
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(integrationsMessages[locale])) {
        if (translate(locale, key) !== value) unreachable.push(`${locale}: ${key}`);
      }
    }
    expect(unreachable).toEqual([]);
  });
});

// =============================================================================
// 2. Реестрҳои backend
// =============================================================================

describe("луғати интегратсия · реестрҳои backend", () => {
  it("ҳар яке аз 144 рӯйдод дар ҳар се забон ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of WEBHOOK_EVENT_CODES) {
        const name = integrationEventName(locale, code);
        // Fallback ХУДИ кодро бармегардонад — маҳз он ҳолатро мегирем.
        if (name === code) missing.push(`${locale}: ${code}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар яке аз 12 доира ном ва тавсиф дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of INTEGRATION_SCOPE_CODES) {
        if (integrationScopeName(locale, code) === code) missing.push(`${locale}: ${code}.name`);
        const descriptionKey = `integrations.scopes.${code}.description`;
        if (integrationsMessages[locale][descriptionKey] === undefined) {
          missing.push(`${locale}: ${code}.description`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар домени каталог ном дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const domain of WEBHOOK_EVENT_DOMAINS) {
        if (integrationsMessages[locale][`integrations.eventDomain.${domain}`] === undefined) {
          missing.push(`${locale}: ${domain}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("ҳар ҳолати калид, endpoint ва таҳвил матн дорад", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of API_KEY_STATUSES) {
        if (integrationsMessages[locale][`integrations.apiKeyStatus.${code}`] === undefined) {
          missing.push(`${locale}: apiKeyStatus.${code}`);
        }
      }
      for (const code of WEBHOOK_ENDPOINT_STATUSES) {
        if (integrationsMessages[locale][`integrations.webhookStatus.${code}`] === undefined) {
          missing.push(`${locale}: webhookStatus.${code}`);
        }
      }
      for (const code of WEBHOOK_DELIVERY_STATUSES) {
        if (integrationsMessages[locale][`integrations.deliveryStatus.${code}`] === undefined) {
          missing.push(`${locale}: deliveryStatus.${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });
});

// =============================================================================
// 3. Хатоҳо ва сабабҳои SSRF
// =============================================================================

describe("луғати интегратсия · хатоҳо", () => {
  it("ҳар 18 коди домен матни ҶУДО дорад", () => {
    for (const locale of LOCALES) {
      const seen = new Map<string, string>();
      for (const code of INTEGRATION_ERROR_CODES) {
        const message = integrationsErrorMessage(locale, code);
        expect(message).not.toBe(integrationsMessages[locale]["integrations.errors.unknown"]);
        const previous = seen.get(message);
        // `integration_stale_version` ва `stale_version` ҳамон маъно доранд ва
        // ҳамон матнро мегиранд — вале дар ин рӯйхат `stale_version` нест.
        expect(previous).toBeUndefined();
        seen.set(message, code);
      }
    }
  });

  it("кодҳои умумии транспорт ва дарвозаи план низ матн доранд", () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      for (const code of [...SHARED_ERROR_CODES, ...PLAN_GATE_ERROR_CODES]) {
        if (integrationsMessages[locale][`integrations.errors.${code}`] === undefined) {
          missing.push(`${locale}: ${code}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("коди ношинос ба паёми умумӣ меафтад, на ба худи код", () => {
    for (const locale of LOCALES) {
      expect(integrationsErrorMessage(locale, "hech_kadom_code")).toBe(
        integrationsMessages[locale]["integrations.errors.unknown"]
      );
    }
  });

  it("ҳар сабаби SSRF паёми ҶУДО дар ҳар се забон дорад", () => {
    for (const locale of LOCALES as Locale[]) {
      const seen = new Map<string, string>();
      for (const reason of WEBHOOK_FORBID_REASONS) {
        const message = webhookUrlReasonMessage(locale, reason);
        expect(message).not.toBe("");
        expect(message).not.toBe(
          integrationsMessages[locale]["integrations.urlReason.unknown"]
        );
        expect(seen.get(message)).toBeUndefined();
        seen.set(message, reason);
      }
    }
  });

  it("сабаби ношинос ба паёми умумии сабаб меафтад", () => {
    for (const locale of LOCALES) {
      expect(webhookUrlReasonMessage(locale, "hech_chiz")).toBe(
        integrationsMessages[locale]["integrations.urlReason.unknown"]
      );
    }
  });
});
