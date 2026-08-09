// Қарордоди SEED — санҷиши пешакии (preflight) маълумоти demo.
//
// *** ЧАРО ИН SPEC ЛОЗИМ АСТ ***
// Ҳамаи spec-ҳои `e2e/crm/` ба маркерҳои устувори `seed_sales_crm --demo`
// (DEMO-LEAD-001, RES-DEMO-001, луғатҳо, объектҳои дастрас) такя мекунанд.
// Агар seed иҷро нашуда бошад, тестҳо на бо сабаби ВОҚЕӢ, балки бо паёмҳои
// норавшани «element(s) not found» меафтанд — ва ташхис соатҳо мегирад.
// Ин spec ҳамон пешниёзҳоро ОШКОРО месанҷад: ҳар набудани маълумот FAIL-и
// возеҳ бо паёми «seed иҷро нашудааст?» медиҳад.
//
// Ин ҷо ҳеҷ skip нест ва ҳеҷ гоҳ намешавад: набудани маълумоти demo хатои
// муҳити санҷиш аст, на сабаби «гузарондан».

import { API } from "../../support/backend";
import { DEMO, expect, test, type CrmLeadRow, type CrmReservationRow } from "../../support/crm";

/** Паёми ягонаи ташхис — ҳамеша ба фармонҳои seed ишора мекунад. */
function seedHint(what: string): string {
  return (
    `${what} — seed иҷро нашудааст? Иҷро кунед: ` +
    `manage.py seed_foundation --demo && manage.py seed_property_inventory --demo && ` +
    `manage.py seed_sales_crm --demo`
  );
}

test.describe("crm seed contract (preflight)", () => {
  test("logs the demo user in and grants the CRM permissions", async ({ crmApi }) => {
    // Худи фикстураи `crmApi` аллакай login + select-company-ро гузашт; ин ҷо
    // танҳо тасдиқ мешавад, ки сессия ВОҚЕАН ширкат ва иҷозатҳои CRM дорад.
    expect(crmApi.session.companyId, seedHint("Корбари demo ширкат надорад")).toBeTruthy();

    const me = await crmApi.get<{ permissions: string[] }>(`${API}/auth/me/`);
    for (const code of [
      "crm_contact.view",
      "crm_lead.view",
      "crm_opportunity.view",
      "reservation.view",
    ]) {
      expect(
        me.permissions,
        seedHint(`Корбари demo иҷозати «${code}»-ро надорад`)
      ).toContain(code);
    }
  });

  test("finds the stable demo lead DEMO-LEAD-001", async ({ crmApi }) => {
    let lead: CrmLeadRow;
    try {
      lead = await crmApi.leadByMarker(DEMO.leadConverted);
    } catch (error) {
      throw new Error(seedHint(`Lead-и «${DEMO.leadConverted}» ёфт нашуд (${String(error)})`));
    }
    expect(lead.campaign_reference).toBe(DEMO.leadConverted);
  });

  test("finds the stable demo reservation RES-DEMO-001", async ({ crmApi }) => {
    let reservation: CrmReservationRow;
    try {
      reservation = await crmApi.reservationByNumber(DEMO.reservation);
    } catch (error) {
      throw new Error(seedHint(`Банди «${DEMO.reservation}» ёфт нашуд (${String(error)})`));
    }
    expect(reservation.reservation_number).toBe(DEMO.reservation);
  });

  test("has at least one LeadSource and one DealStage dictionary row", async ({ crmApi }) => {
    const sources = await crmApi.leadSources();
    expect(sources.length, seedHint("Луғати LeadSource холист")).toBeGreaterThanOrEqual(1);

    const stages = await crmApi.dealStages();
    expect(stages.length, seedHint("Луғати DealStage холист")).toBeGreaterThanOrEqual(1);
  });

  test("has at least three available units for holds and showings", async ({ crmApi }) => {
    // Спекҳои reservations/matching то се объекти ҶУДОГОНАи «available»
    // мегиранд (`availableUnit(skip)`) — камтар аз се маънои афтиши
    // ба сенария бегонаро дорад.
    const page = await crmApi.units({ status: "available", page_size: 20 });
    expect(
      page.count,
      seedHint(`Ҳамагӣ ${page.count} объекти «available» ҳаст, лозим >=3`)
    ).toBeGreaterThanOrEqual(3);
  });
});
