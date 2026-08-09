// E2E-и намоёнии оммавӣ: нархи пинҳон, ҳолатҳо, publish/unpublish-и зинда,
// изолятсияи tenant ва SEO (§66-и супориши Phase 4.5).
//
// Ҳар тесте, ки ҳолатро тағйир медиҳад, онро дар `finally` БАРМЕГАРДОНАД —
// маҷмӯа бояд ду бор пай дар пай ҳамон натиҷаро диҳад.

import {
  PUBLISHED_SPECS,
  SEL,
  STATUS_TEXT_TG,
  TEXT_TG,
  apartmentTest as test,
  buildingScope,
  cardOf,
  cardTitles,
  expect,
  openCatalog,
  publishUnit,
  unpublishUnit,
} from "../../support/apartments";
import {
  UNKNOWN_TENANT_SLUG,
  publicFetch,
  publicOrigin,
} from "../../support/public";

test.describe("Phase 4.5 — намоёнии оммавӣ ва изолятсия", () => {
  test("корти квартираи бе нархи ошкор матни «Нарх бо дархост»-ро медиҳад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    const hidden = cardOf(page, "APT-E2E-104");
    await expect(hidden).toHaveCount(1);
    await expect(hidden.locator(".apt-card-price")).toHaveAttribute(
      "data-hidden-price",
      "true",
    );
    await expect(hidden.locator(".apt-card-price")).toHaveText(
      TEXT_TG.priceHidden,
    );
    // Нархи «пинҳон» ҲЕҶ ҷои корт пайдо намешавад — на ҳамчун нархи 1 м²,
    // на ҳамчун матни дигар.
    await expect(hidden).not.toContainText("290");
    await expect(hidden.locator(".apt-card-price-m2")).toHaveCount(0);

    // Квартираи муқаррарӣ нархи ошкор дорад — муқоиса исбот мекунад, ки
    // «пинҳон» аз «нарх умуман нест» фарқ мекунад.
    const visible = cardOf(page, "APT-E2E-101");
    await expect(visible.locator(".apt-card-price")).toHaveAttribute(
      "data-hidden-price",
      "false",
    );
  });

  test("ҳолати «Банд шудааст» дар корт ва дар ҷадвал дуруст нишон дода мешавад", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    const reserved = cardOf(page, "APT-E2E-106");
    await expect(reserved).toHaveAttribute("data-status", "reserved");
    await expect(reserved.locator(".apt-status")).toContainText(
      STATUS_TEXT_TG.reserved,
    );
  });

  test("ҳолатҳои «Фурӯхта шуд» ва «Дастнорас» аз mapping-и §3 меоянд", async ({
    page,
    apartments,
  }) => {
    await openCatalog(page, apartments, buildingScope(apartments));

    await expect(cardOf(page, "APT-E2E-204")).toHaveAttribute(
      "data-status",
      "sold",
    );
    await expect(
      cardOf(page, "APT-E2E-204").locator(".apt-status"),
    ).toContainText(STATUS_TEXT_TG.sold);
    // `not_for_sale`-и дохилӣ -> `not_available`-и оммавӣ; сабаби дохилӣ
    // (`blocked_reason`) ҲЕҶ ГОҲ ба саҳифаи оммавӣ намебарояд.
    await expect(cardOf(page, "APT-E2E-207")).toHaveAttribute(
      "data-status",
      "not_available",
    );
    await expect(
      cardOf(page, "APT-E2E-207").locator(".apt-status"),
    ).toContainText(STATUS_TEXT_TG.not_available);
  });

  test("unpublish квартираро аз каталог мебарорад, publish бармегардонад", async ({
    page,
    apartments,
  }) => {
    const target = apartments.data.units.find(
      (unit) => unit.spec.number === "APT-E2E-205",
    );
    if (!target) throw new Error("Квартираи APT-E2E-205 дар фикстура нест");

    await openCatalog(page, apartments, buildingScope(apartments));
    expect(await cardTitles(page)).toHaveLength(PUBLISHED_SPECS.length);

    try {
      await unpublishUnit(
        apartments.request,
        apartments.data.session,
        target.id,
      );
      await page.reload();
      await expect(page.locator(SEL.root)).toHaveAttribute(
        "data-status",
        "ready",
      );

      const afterUnpublish = await cardTitles(page);
      expect(afterUnpublish).toHaveLength(PUBLISHED_SPECS.length - 1);
      expect(
        afterUnpublish.some((title) => title.includes("APT-E2E-205")),
      ).toBe(false);
    } finally {
      await publishUnit(apartments.request, apartments.data.session, target.id);
    }

    await page.reload();
    await expect(page.locator(SEL.root)).toHaveAttribute(
      "data-status",
      "ready",
    );
    const restored = await cardTitles(page);
    expect(restored).toHaveLength(PUBLISHED_SPECS.length);
    expect(restored.some((title) => title.includes("APT-E2E-205"))).toBe(true);
  });

  test("квартираи DRAFT пас аз publish пайдо мешавад ва пас аз unpublish нест мешавад", async ({
    page,
    apartments,
  }) => {
    const draft = apartments.data.draft;

    await openCatalog(page, apartments, buildingScope(apartments));
    expect(
      (await cardTitles(page)).some((title) =>
        title.includes(draft.spec.number),
      ),
    ).toBe(false);

    try {
      await publishUnit(apartments.request, apartments.data.session, draft.id);
      await page.reload();
      await expect(page.locator(SEL.root)).toHaveAttribute(
        "data-status",
        "ready",
      );
      expect(
        (await cardTitles(page)).some((title) =>
          title.includes(draft.spec.number),
        ),
      ).toBe(true);
    } finally {
      await unpublishUnit(
        apartments.request,
        apartments.data.session,
        draft.id,
      );
    }

    await page.reload();
    await expect(page.locator(SEL.root)).toHaveAttribute(
      "data-status",
      "ready",
    );
    expect(
      (await cardTitles(page)).some((title) =>
        title.includes(draft.spec.number),
      ),
    ).toBe(false);
  });

  test("зерсоҳаи бе tenant каталогро намедиҳад ва ҳеҷ маълумоти ширкатро фош намекунад", async ({
    page,
    apartments,
  }) => {
    const foreign = publicOrigin(apartments.baseURL, UNKNOWN_TENANT_SLUG);
    await page.goto(`${foreign}/tg/apartments`);

    await expect(page.locator(SEL.card)).toHaveCount(0);
    const body = await page.locator("body").innerText();
    for (const spec of PUBLISHED_SPECS.slice(0, 3)) {
      expect(body).not.toContain(spec.number);
    }
    expect(body).not.toContain(apartments.data.buildingSlug);
  });

  test("API-и оммавӣ бо зерсоҳаи бегона квартираҳои tenant-ро намедиҳад", async ({
    apartments,
  }) => {
    const response = await apartments.request.get(
      `${apartments.baseURL}/api/public/v1/apartments/?locale=tg`,
      {
        headers: {
          Host: `${UNKNOWN_TENANT_SLUG}.${new URL(apartments.baseURL).host}`,
        },
      },
    );
    expect(response.ok()).toBeFalsy();
    const text = await response.text();
    expect(text).not.toContain("APT-E2E-");
  });

  test("SEO: route-и базавӣ индексатсия мешавад, ҳар филтр -> noindex,follow", async ({
    apartments,
  }) => {
    const base = await publicFetch(
      apartments.request,
      apartments.baseURL,
      "/tg/apartments",
    );
    expect(base.status).toBe(200);
    expect(base.body).not.toContain('name="robots" content="noindex');
    expect(base.body).toContain('rel="canonical"');

    const filtered = await publicFetch(
      apartments.request,
      apartments.baseURL,
      `/tg/apartments${buildingScope(apartments)}`,
    );
    expect(filtered.status).toBe(200);
    expect(filtered.body).toContain("noindex");
    expect(filtered.body).toContain("follow");
    // Canonical ҳамеша ба route-и БАЗАВӢ ишора мекунад — вагарна ҳазорон
    // комбинатсияи филтр ҳамчун саҳифаи алоҳида индексатсия мешуд (§9).
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(
      filtered.body,
    )?.[1];
    expect(canonical).toBeDefined();
    expect(new URL(canonical ?? "").pathname).toBe("/tg/apartments");
    expect(canonical).not.toContain("building=");
  });
});
