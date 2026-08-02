// Тестҳои қабати рӯйдодҳои каталоги хонаҳо (§54).
//
// Ду гурӯҳи кафолат санҷида мешавад:
//
//   1. МАҲРАМИЯТ — ҳеҷ матни хоми ҷустуҷӯ, телефон, email, token ё қимати
//      дақиқи филтр ба payload намеравад. Инро на «ният», балки allowlist
//      кафолат медиҳад, бинобар ин тест дидаю дониста маълумоти «ифлос»-ро
//      ба API медиҳад ва натиҷаро месанҷад.
//   2. ХОМӮШИИ ПЕШФАРЗ — бе танзимоти tenant, бе муҳити production ё бе
//      розигӣ ҳеҷ рӯйдод намеравад.
//
// Компонент бо `createElement` render мешавад (файл `.ts` аст — ҳамон файле,
// ки қарордоди супориш талаб мекунад), то ҳам қабат ва ҳам ҷойҳои даъват дар
// ЯК ҷо санҷида шаванд.

import { createElement, useRef } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithTenant, makeBootstrap } from "../../app/components/__tests__/_harness/fixtures";
import {
  resetNavigation,
  setTestLocation,
} from "../../app/components/__tests__/_harness/nextNavigation";
import { ApartmentCatalog } from "../../app/features/apartments/ApartmentCatalog";
import type { ApartmentCatalogFetcher } from "../../app/features/apartments/api";
import { parseApartmentQuery } from "../../app/features/apartments/query";
import type { ApartmentCatalogResponse } from "../../app/features/apartments/types";
import {
  makeApartment,
  makeCatalogResponse,
} from "../../app/features/apartments/__tests__/_fixtures";
import { APARTMENT_QUERY_KEYS } from "../apartmentQuery";
import {
  ANALYTICS_CONSENT_COOKIE,
  ANALYTICS_PROVIDER_KEYS,
  APARTMENT_ANALYTICS_EVENTS,
  APARTMENT_ANALYTICS_PAYLOAD_KEYS,
  APARTMENT_FILTER_CATEGORIES,
  APARTMENT_RESULT_BUCKETS,
  apartmentClickTarget,
  apartmentResultBucket,
  buildApartmentAnalyticsPayload,
  createApartmentAnalytics,
  isApartmentAnalyticsEnabled,
  readAnalyticsConsent,
  resolveAnalyticsProviders,
  useApartmentCardTracking,
  type ApartmentAnalyticsPayload,
} from "../analytics";

const TENANT_ID = "11111111-1111-4111-8111-111111111111";
const GTM = { google_tag_manager_id: "GTM-ABC123" };

/** Контроллери ФАЪОЛ бо sink-и тазриқшуда — ҳамаи шартҳо иҷро шудаанд. */
function enabledAnalytics(overrides: Record<string, unknown> = {}) {
  const events: ApartmentAnalyticsPayload[] = [];
  const analytics = createApartmentAnalytics({
    tenantId: TENANT_ID,
    analytics: GTM,
    environment: "production",
    consent: "granted",
    sink: (payload) => events.push(payload),
    ...overrides,
  });
  return { analytics, events };
}

// --- 1. Сатили шумораи натиҷа ------------------------------------------------
describe("apartmentResultBucket", () => {
  it("ҳудудҳои сатилҳоро дақиқ ҷудо мекунад", () => {
    expect(apartmentResultBucket(0)).toBe("0");
    expect(apartmentResultBucket(1)).toBe("1-10");
    expect(apartmentResultBucket(10)).toBe("1-10");
    expect(apartmentResultBucket(11)).toBe("11-50");
    expect(apartmentResultBucket(50)).toBe("11-50");
    expect(apartmentResultBucket(51)).toBe("51-200");
    expect(apartmentResultBucket(200)).toBe("51-200");
    expect(apartmentResultBucket(201)).toBe("200+");
    expect(apartmentResultBucket(1_000_000)).toBe("200+");
  });

  it("қимати нодуруст ё манфиро ҳамчун сифр мешуморад", () => {
    expect(apartmentResultBucket(-5)).toBe("0");
    expect(apartmentResultBucket(Number.NaN)).toBe("0");
    expect(apartmentResultBucket(Number.POSITIVE_INFINITY)).toBe("200+");
  });

  it("шумораи ДАҚИҚ ҳеҷ гоҳ ба payload намеравад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.catalogView({ source: "catalog", resultCount: 137 });
    expect(events[0]?.result_bucket).toBe("51-200");
    expect(JSON.stringify(events[0])).not.toContain("137");
  });

  it("рӯйхати сатилҳо ҳамон чор ҳудуди §54 аст", () => {
    expect([...APARTMENT_RESULT_BUCKETS]).toEqual(["0", "1-10", "11-50", "51-200", "200+"]);
  });
});

// --- 2. Provider-ҳо ----------------------------------------------------------
describe("resolveAnalyticsProviders", () => {
  it("танҳо чор калиди allowlist-и backend-ро мешиносад", () => {
    expect([...ANALYTICS_PROVIDER_KEYS]).toEqual([
      "google_analytics_id",
      "google_tag_manager_id",
      "yandex_metrika_id",
      "facebook_pixel_id",
    ]);
  });

  it("калиди бегона (аз ҷумла secret) партофта мешавад", () => {
    const providers = resolveAnalyticsProviders({
      google_analytics_id: "G-12345",
      analytics_api_secret: "super-secret-value",
      verification_token: "tok_abc",
    });
    expect(providers).toEqual([{ key: "google_analytics_id", id: "G-12345" }]);
  });

  it("шакли нодуруст ва ID-и холӣ ҳамчун «нест» ҳисоб мешавад", () => {
    expect(resolveAnalyticsProviders(null)).toEqual([]);
    expect(resolveAnalyticsProviders("G-12345")).toEqual([]);
    expect(resolveAnalyticsProviders({ google_analytics_id: "   " })).toEqual([]);
    expect(resolveAnalyticsProviders({ google_analytics_id: 42 })).toEqual([]);
    expect(resolveAnalyticsProviders({ yandex_metrika_id: "id with space" })).toEqual([]);
  });
});

// --- 3. Хомӯшии пешфарз ------------------------------------------------------
describe("хомӯшии пешфарз", () => {
  const base = {
    tenantId: TENANT_ID,
    analytics: GTM,
    environment: "production",
    consent: "granted" as const,
  };

  it("бе танзимоти analytics-и tenant хомӯш аст", () => {
    expect(isApartmentAnalyticsEnabled({ ...base, analytics: null })).toBe(false);
    expect(isApartmentAnalyticsEnabled({ ...base, analytics: {} })).toBe(false);
  });

  it("берун аз production хомӯш аст", () => {
    for (const environment of ["development", "test", "preview", ""]) {
      expect(isApartmentAnalyticsEnabled({ ...base, environment })).toBe(false);
    }
  });

  it("бе розигии ошкоро хомӯш аст", () => {
    expect(isApartmentAnalyticsEnabled({ ...base, consent: "unknown" })).toBe(false);
    expect(isApartmentAnalyticsEnabled({ ...base, consent: "denied" })).toBe(false);
  });

  it("бо ҳамаи се шарт фаъол мешавад", () => {
    expect(isApartmentAnalyticsEnabled(base)).toBe(true);
  });

  it("контроллери хомӯш ҳеҷ рӯйдод намефиристад", () => {
    const events: ApartmentAnalyticsPayload[] = [];
    const analytics = createApartmentAnalytics({
      tenantId: TENANT_ID,
      analytics: null,
      environment: "production",
      consent: "granted",
      sink: (payload) => events.push(payload),
    });
    expect(analytics.enabled).toBe(false);
    analytics.catalogView({ source: "catalog", resultCount: 5 });
    analytics.filterApply({ source: "filter_panel", filters: ["rooms"] });
    analytics.filterClear({ source: "filter_panel" });
    analytics.sortChange({ source: "toolbar", sort: "price_asc" });
    analytics.viewModeChange({ source: "toolbar", view: "list" });
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001" });
    analytics.cardClick({ source: "grid", apartmentId: "apt-0001" });
    analytics.phoneClick({ source: "grid", apartmentId: "apt-0001" });
    expect(events).toEqual([]);
  });
});

// --- 4. Розигӣ ---------------------------------------------------------------
describe("readAnalyticsConsent", () => {
  it("бе cookie — «unknown» (яъне хомӯш)", () => {
    expect(readAnalyticsConsent({ cookie: "" })).toBe("unknown");
    expect(readAnalyticsConsent({ cookie: "bh.public.locale=tg" })).toBe("unknown");
  });

  it("cookie-и ошкоро хонда мешавад", () => {
    expect(readAnalyticsConsent({ cookie: `${ANALYTICS_CONSENT_COOKIE}=granted` })).toBe("granted");
    expect(readAnalyticsConsent({ cookie: `${ANALYTICS_CONSENT_COOKIE}=denied` })).toBe("denied");
    expect(readAnalyticsConsent({ cookie: `${ANALYTICS_CONSENT_COOKIE}=maybe` })).toBe("unknown");
  });

  it("Do Not Track аз cookie болотар аст", () => {
    expect(
      readAnalyticsConsent({
        cookie: `${ANALYTICS_CONSENT_COOKIE}=granted`,
        doNotTrack: "1",
      }),
    ).toBe("denied");
  });
});

// --- 5. Шакли payload-и ҳар ҳашт рӯйдод --------------------------------------
describe("payload-и рӯйдодҳо", () => {
  it("ҳашт рӯйдоди §54 эълон шудаанд", () => {
    expect([...APARTMENT_ANALYTICS_EVENTS]).toEqual([
      "apartment_catalog_view",
      "apartment_filter_apply",
      "apartment_filter_clear",
      "apartment_sort_change",
      "apartment_view_mode_change",
      "apartment_card_impression",
      "apartment_card_click",
      "apartment_phone_click",
    ]);
  });

  it("ҳар рӯйдод бо payload-и дурусти худ меравад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.catalogView({ source: "catalog", resultCount: 7, sort: "featured", view: "grid" });
    analytics.filterApply({ source: "filter_panel", filters: ["rooms", "min_price"], resultCount: 7 });
    analytics.filterClear({ source: "active_chips", resultCount: 7 });
    analytics.sortChange({ source: "toolbar", sort: "price_desc", resultCount: 7 });
    analytics.viewModeChange({ source: "toolbar", view: "list", resultCount: 7 });
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001", resultCount: 7 });
    analytics.cardClick({ source: "grid", apartmentId: "apt-0001", resultCount: 7 });
    analytics.phoneClick({ source: "list", apartmentId: "apt-0002", resultCount: 7 });

    expect(events.map((payload) => payload.event)).toEqual([...APARTMENT_ANALYTICS_EVENTS]);
    expect(events[0]).toEqual({
      event: "apartment_catalog_view",
      tenant_id: TENANT_ID,
      source: "catalog",
      result_bucket: "1-10",
      sort: "featured",
      view: "grid",
    });
    expect(events[1]).toEqual({
      event: "apartment_filter_apply",
      tenant_id: TENANT_ID,
      source: "filter_panel",
      // Тартиби каноникӣ (`APARTMENT_FILTER_CATEGORIES`), на тартиби даъват.
      filters: ["rooms", "min_price"],
      result_bucket: "1-10",
    });
    expect(events[3]?.sort).toBe("price_desc");
    expect(events[4]?.view).toBe("list");
    expect(events[6]).toEqual({
      event: "apartment_card_click",
      tenant_id: TENANT_ID,
      source: "grid",
      apartment_id: "apt-0001",
      result_bucket: "1-10",
    });
    expect(events[7]?.event).toBe("apartment_phone_click");
    expect(events[7]?.apartment_id).toBe("apt-0002");
  });

  it("ҳар payload ТАНҲО калидҳои allowlist дорад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.catalogView({ source: "catalog", resultCount: 3 });
    analytics.cardClick({ source: "grid", apartmentId: "apt-0001" });
    for (const payload of events) {
      for (const key of Object.keys(payload)) {
        expect(APARTMENT_ANALYTICS_PAYLOAD_KEYS).toContain(key);
      }
    }
  });

  it("рӯйдоди ношинос, tenant-и нодуруст ё сарчашмаи ношинос сохта намешавад", () => {
    expect(buildApartmentAnalyticsPayload("apartment_secret_leak", TENANT_ID, { source: "catalog" })).toBeNull();
    expect(buildApartmentAnalyticsPayload("apartment_catalog_view", "", { source: "catalog" })).toBeNull();
    expect(
      buildApartmentAnalyticsPayload("apartment_catalog_view", "info@acme.example", { source: "catalog" }),
    ).toBeNull();
    expect(
      buildApartmentAnalyticsPayload("apartment_catalog_view", TENANT_ID, { source: "email_footer" }),
    ).toBeNull();
  });

  it("`apartment_filter_apply` бе категорияи филтри воқеӣ намеравад", () => {
    const { analytics, events } = enabledAnalytics();
    // sort/view/page филтр НЕСТанд — онҳо рӯйдоди худро доранд.
    analytics.filterApply({ source: "toolbar", filters: ["sort", "view", "page", "page_size"] });
    analytics.filterApply({ source: "toolbar", filters: [] });
    expect(events).toEqual([]);
  });
});

// --- 6. МАҲРАМИЯТ: ҳеҷ PII ва ҳеҷ қимати дақиқи филтр -------------------------
describe("маҳрамият", () => {
  it("категорияҳои филтр маҳз майдонҳои филтри query-и каталоганд", () => {
    const nonFilterKeys = ["sort", "page", "page_size", "view"];
    const expected = [...APARTMENT_QUERY_KEYS]
      .filter((key) => !nonFilterKeys.includes(key))
      .sort();
    expect([...APARTMENT_FILTER_CATEGORIES].sort()).toEqual(expected);
  });

  it("матни хоми ҷустуҷӯ ҳеҷ гоҳ намебарояд — танҳо номи «search»", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.filterApply({
      source: "filter_panel",
      // Даъваткунандаи «бад»: ба ҷои НОМ қимат медиҳад.
      filters: ["search", "хонаи Алӣ дар Душанбе", "search=хонаи Алӣ"],
      resultCount: 4,
    });
    const serialized = JSON.stringify(events);
    expect(events[0]?.filters).toEqual(["search"]);
    expect(serialized).not.toContain("Алӣ");
    expect(serialized).not.toContain("Душанбе");
  });

  it("телефон, email, token ва қимати дақиқи нарх партофта мешаванд", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.cardClick({
      source: "grid",
      // Ҳамаи инҳо ҳамчун `apartmentId` дода шудаанд — ва ҳеҷ кадом
      // намегузарад: шакли ID-и оммавӣ қатъист.
      apartmentId: "+992 900 00 00 01",
      filters: ["min_price=480000", "480000.00", "TJS 480000"],
      resultCount: 4,
    } as never);
    analytics.cardClick({ source: "grid", apartmentId: "info@acme.example" } as never);
    analytics.cardClick({
      source: "grid",
      apartmentId: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig",
    } as never);

    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain("992");
    expect(serialized).not.toContain("@");
    expect(serialized).not.toContain("eyJ");
    expect(serialized).not.toContain("480000");
    for (const payload of events) expect(payload.apartment_id).toBeUndefined();
  });

  it("майдони номаълуми payload тамоман партофта мешавад", () => {
    const payload = buildApartmentAnalyticsPayload("apartment_catalog_view", TENANT_ID, {
      source: "catalog",
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ...({ search: "хонаи Алӣ", preview_token: "tok_abc", email: "a@b.c" } as any),
    });
    expect(payload).not.toBeNull();
    expect(Object.keys(payload as object).sort()).toEqual(["event", "source", "tenant_id"]);
  });
});

// --- 7. Impression такрор намешавад ------------------------------------------
describe("impression", () => {
  it("як хона як бор ҳисоб мешавад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001", resultCount: 2 });
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001", resultCount: 2 });
    analytics.cardImpression({ source: "list", apartmentId: "apt-0001", resultCount: 2 });
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0002", resultCount: 2 });
    expect(events.map((payload) => payload.apartment_id)).toEqual(["apt-0001", "apt-0002"]);
  });

  it("баъди тағйири маҷмӯи натиҷа аз нав ҳисоб мешавад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001" });
    analytics.resetImpressions();
    analytics.cardImpression({ source: "grid", apartmentId: "apt-0001" });
    expect(events).toHaveLength(2);
  });

  it("бе ID-и эътибордор impression намеравад", () => {
    const { analytics, events } = enabledAnalytics();
    analytics.cardImpression({ source: "grid", apartmentId: null });
    analytics.cardImpression({ source: "grid" });
    expect(events).toEqual([]);
  });
});

// --- 8. Sink-и пешфарз: no-op бе provider-и боршуда ---------------------------
describe("sink-и пешфарз", () => {
  const globals = window as unknown as Record<string, unknown>;

  afterEach(() => {
    delete globals.dataLayer;
    delete globals.gtag;
    delete globals.ym;
    delete globals.fbq;
  });

  it("бе global-и provider ҳеҷ хато ва ҳеҷ log намедиҳад", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const analytics = createApartmentAnalytics({
      tenantId: TENANT_ID,
      analytics: { google_analytics_id: "G-12345", yandex_metrika_id: "87654321" },
      environment: "production",
      consent: "granted",
    });
    expect(analytics.enabled).toBe(true);
    expect(() => analytics.catalogView({ source: "catalog", resultCount: 3 })).not.toThrow();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    logSpy.mockRestore();
  });

  it("ба `dataLayer`-и GTM менависад, вақте он ҳаст", () => {
    const layer: unknown[] = [];
    globals.dataLayer = layer;
    const analytics = createApartmentAnalytics({
      tenantId: TENANT_ID,
      analytics: GTM,
      environment: "production",
      consent: "granted",
    });
    analytics.catalogView({ source: "catalog", resultCount: 3 });
    expect(layer).toEqual([
      {
        event: "apartment_catalog_view",
        tenant_id: TENANT_ID,
        source: "catalog",
        result_bucket: "1-10",
      },
    ]);
  });

  it("хатои tracker-и беруна ба саҳифа намерасад", () => {
    globals.gtag = () => {
      throw new Error("tracker afkand");
    };
    const analytics = createApartmentAnalytics({
      tenantId: TENANT_ID,
      analytics: { google_analytics_id: "G-12345" },
      environment: "production",
      consent: "granted",
    });
    expect(() => analytics.cardClick({ source: "grid", apartmentId: "apt-0001" })).not.toThrow();
  });
});

// --- 9. Шинохти элементи пахсшуда --------------------------------------------
describe("apartmentClickTarget", () => {
  function buildDom(): HTMLElement {
    const root = document.createElement("div");
    root.innerHTML = `
      <article data-apartment-id="apt-0001">
        <a id="detail" href="/tg/apartments/apt-0001">тафсилот</a>
        <a id="phone" href="tel:+992900000001">+992 900 00 00 01</a>
      </article>
      <p id="outside">берун</p>
    `;
    document.body.append(root);
    return root;
  }

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("истиноди `tel:` ҳамчун телефон шинохта мешавад (на пахши корт)", () => {
    buildDom();
    const hit = apartmentClickTarget(document.getElementById("phone"));
    expect(hit).toEqual({ kind: "phone", apartmentId: "apt-0001" });
  });

  it("ҳар пахши дигар дар дохили корт — пахши корт", () => {
    buildDom();
    expect(apartmentClickTarget(document.getElementById("detail"))).toEqual({
      kind: "card",
      apartmentId: "apt-0001",
    });
  });

  it("берун аз корт ҳеҷ рӯйдод нест", () => {
    buildDom();
    expect(apartmentClickTarget(document.getElementById("outside"))).toBeNull();
    expect(apartmentClickTarget(null)).toBeNull();
  });
});

// --- 10. Делегатсия: impression + пахши корт/телефон дар DOM -------------------
describe("useApartmentCardTracking", () => {
  it("impression-и элементҳо ва ҳарду навъи пахшро мегирад", async () => {
    const { analytics, events } = enabledAnalytics();
    const user = userEvent.setup();

    // Компоненти хурд: ҳудуди воқеӣ + ду корт (яке бо истиноди `tel:`).
    function Harness() {
      const containerRef = useRef<HTMLElement | null>(null);
      useApartmentCardTracking({
        analytics,
        containerRef,
        source: "grid",
        itemsKey: "apt-0001,apt-0002",
        resultCount: 2,
      });
      return createElement(
        "section",
        {
          ref: containerRef,
          // jsdom навигатсияи воқеиро дастгирӣ намекунад; `preventDefault`
          // танҳо огоҳии он аст, ба шунавандаи делегатсияшуда (native,
          // болотар аз React) ҳеҷ таъсир надорад.
          onClick: (event: { preventDefault: () => void }) => event.preventDefault(),
        },
        createElement(
          "article",
          { "data-apartment-id": "apt-0001", key: "a" },
          createElement("a", { href: "/tg/apartments/apt-0001" }, "тафсилот"),
        ),
        createElement(
          "article",
          { "data-apartment-id": "apt-0002", key: "b" },
          createElement("a", { href: "tel:+992900000002" }, "занг"),
        ),
      );
    }

    render(createElement(Harness));

    // jsdom `IntersectionObserver` надорад -> fallback: ҳар ду корт ЯКБОР
    // ҳамчун дидашуда ҳисоб мешаванд.
    await waitFor(() => expect(events).toHaveLength(2));
    expect(events.map((payload) => payload.event)).toEqual([
      "apartment_card_impression",
      "apartment_card_impression",
    ]);

    await user.click(screen.getByText("тафсилот"));
    await user.click(screen.getByText("занг"));

    expect(events.slice(2).map((payload) => [payload.event, payload.apartment_id])).toEqual([
      ["apartment_card_click", "apt-0001"],
      ["apartment_phone_click", "apt-0002"],
    ]);
    // Рақами телефон дар ҳеҷ payload нест.
    expect(JSON.stringify(events)).not.toContain("992");
  });
});

// --- 11. Ҷойҳои даъват дар худи каталог ---------------------------------------
describe("даъватҳо дар каталоги воқеӣ", () => {
  const BASE = "/tg/apartments";
  const globals = window as unknown as Record<string, unknown>;
  let layer: unknown[];

  function payloads(): ApartmentAnalyticsPayload[] {
    return layer as ApartmentAnalyticsPayload[];
  }

  function names(): string[] {
    return payloads().map((payload) => payload.event);
  }

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
    document.cookie = `${ANALYTICS_CONSENT_COOKIE}=granted; path=/`;
    layer = [];
    globals.dataLayer = layer;
    resetNavigation(BASE);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete globals.dataLayer;
  });

  function mount(response: ApartmentCatalogResponse, search = "") {
    resetNavigation(search === "" ? BASE : `${BASE}?${search}`);
    const fetcher: ApartmentCatalogFetcher = async () => ({ ok: true, data: response });
    return renderWithTenant(
      createElement(ApartmentCatalog, {
        initialData: response,
        initialQuery: parseApartmentQuery(new URLSearchParams(search)),
        fetcher,
        onNavigate: setTestLocation,
      }),
      { bootstrap: makeBootstrap({ analytics: GTM }) },
    );
  }

  it("намоиши саҳифа + impression-и кортҳо як бор мераванд", async () => {
    const response = makeCatalogResponse({
      results: [
        makeApartment({ public_id: "apt-0001" }),
        makeApartment({ public_id: "apt-0002" }),
      ],
    });
    mount(response);

    await waitFor(() => expect(names()).toContain("apartment_catalog_view"));
    await waitFor(() =>
      expect(names().filter((name) => name === "apartment_card_impression")).toHaveLength(2),
    );

    const view = payloads().find((payload) => payload.event === "apartment_catalog_view");
    expect(view).toEqual({
      event: "apartment_catalog_view",
      tenant_id: "11111111-1111-4111-8111-111111111111",
      source: "catalog",
      result_bucket: "1-10",
      sort: "featured",
      view: "grid",
    });
    // Такрори render рӯйдоди дуюм намедиҳад.
    expect(names().filter((name) => name === "apartment_catalog_view")).toHaveLength(1);
  });

  it("тағйири тартиб ва намуд рӯйдодҳои худро медиҳанд", async () => {
    const user = userEvent.setup();
    const { container } = mount(makeCatalogResponse());
    await waitFor(() => expect(names()).toContain("apartment_catalog_view"));

    const sortSelect = container.querySelector("#apt-sort");
    expect(sortSelect).not.toBeNull();
    await user.selectOptions(sortSelect as HTMLSelectElement, "price_asc");
    await waitFor(() => expect(names()).toContain("apartment_sort_change"));
    const sortEvent = payloads().find((payload) => payload.event === "apartment_sort_change");
    expect(sortEvent?.sort).toBe("price_asc");
    expect(sortEvent?.source).toBe("toolbar");

    const listButton = container.querySelector('[data-view="list"]');
    expect(listButton).not.toBeNull();
    await user.click(listButton as HTMLElement);
    await waitFor(() => expect(names()).toContain("apartment_view_mode_change"));
    const viewEvent = payloads().find(
      (payload) => payload.event === "apartment_view_mode_change",
    );
    expect(viewEvent?.view).toBe("list");
    expect(viewEvent?.source).toBe("toolbar");
  });

  it("хориҷи чип рӯйдоди `filter_apply` бо НОМИ филтр медиҳад, БЕ матни ҷустуҷӯ", async () => {
    const user = userEvent.setup();
    // `search=Алӣ` — матни хоми ҷустуҷӯи корбар.
    const { container } = mount(makeCatalogResponse(), "search=%D0%90%D0%BB%D3%A3");
    await waitFor(() => expect(names()).toContain("apartment_catalog_view"));

    const chip = container.querySelector('[data-chip="search"]');
    expect(chip).not.toBeNull();
    await user.click(chip as HTMLElement);

    await waitFor(() => expect(names()).toContain("apartment_filter_apply"));
    const applyEvent = payloads().find((payload) => payload.event === "apartment_filter_apply");
    expect(applyEvent?.filters).toEqual(["search"]);
    expect(applyEvent?.source).toBe("active_chips");
    expect(JSON.stringify(payloads())).not.toContain("Алӣ");
  });

  it("тозакунии ҳамаи филтрҳо рӯйдоди `filter_clear` медиҳад", async () => {
    const user = userEvent.setup();
    const { container } = mount(makeCatalogResponse(), "search=%D0%90%D0%BB%D3%A3");
    await waitFor(() => expect(names()).toContain("apartment_catalog_view"));

    const clear = container.querySelector(".apt-chips-clear");
    expect(clear).not.toBeNull();
    await user.click(clear as HTMLElement);

    await waitFor(() => expect(names()).toContain("apartment_filter_clear"));
    expect(
      payloads().find((payload) => payload.event === "apartment_filter_clear")?.source,
    ).toBe("active_chips");
    expect(JSON.stringify(payloads())).not.toContain("Алӣ");
  });

  it("бе танзимоти analytics-и tenant ҳеҷ рӯйдод намеравад", async () => {
    const response = makeCatalogResponse();
    resetNavigation(BASE);
    const fetcher: ApartmentCatalogFetcher = async () => ({ ok: true, data: response });
    renderWithTenant(
      createElement(ApartmentCatalog, {
        initialData: response,
        initialQuery: parseApartmentQuery(new URLSearchParams("")),
        fetcher,
        onNavigate: setTestLocation,
      }),
      { bootstrap: makeBootstrap({ analytics: null }) },
    );
    await waitFor(() => expect(screen.getAllByRole("article").length).toBeGreaterThan(0));
    expect(layer).toEqual([]);
  });
});
