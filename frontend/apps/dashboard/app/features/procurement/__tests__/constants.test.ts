// Тестҳои регрессионии матритсаи амалҳо (аудити мухолифатии Phase 6).
//
// Матритсаи `constants.ts` бояд АЙНАН қабати service/view-и backend-ро
// такрор кунад — ҳар мухолифат тугмаеро нишон медиҳад, ки сервер бо 403/422
// рад мекунад (ё тугмаи коршавандаро пинҳон мекунад):
//   * award: `RFQViewSet.required_permissions["award"] = procurement.manage`;
//   * record_response: танҳо аз {issued, responses_pending}
//     (`services_requests.record_rfq_response`);
//   * PR rejected: `PR_TRANSITIONS[REJECTED] = {draft, cancelled}` — submit нест;
//   * supplier approved: `services_suppliers.TRANSITIONS[APPROVED]` archive надорад;
//   * PO partially_delivered: `amend_order` танҳо барои issued аст.

import { describe, expect, it } from "vitest";
import {
  PROCUREMENT_PERMISSIONS,
  orderActionsFor,
  requestActionsFor,
  rfqActionsFor,
  supplierActionsFor,
} from "../constants";

const grant =
  (...codes: string[]) =>
  (code: string): boolean =>
    codes.includes(code);

const grantAll = (): boolean => true;

const names = (specs: ReadonlyArray<{ action: string }>): string[] =>
  specs.map((spec) => spec.action);

describe("RFQ: award", () => {
  it("бо procurement.manage намоён аст (иҷозати воқеии backend)", () => {
    const actions = names(
      rfqActionsFor("responses_received", grant(PROCUREMENT_PERMISSIONS.manage))
    );
    expect(actions).toContain("award");
  });

  it("танҳо бо procurement.approve намоён НЕСТ — backend manage мехоҳад", () => {
    const actions = names(
      rfqActionsFor("responses_received", grant(PROCUREMENT_PERMISSIONS.approve))
    );
    expect(actions).not.toContain("award");
  });
});

describe("RFQ: recordResponse", () => {
  it.each(["responses_received", "evaluating"] as const)(
    "аз %s пешниҳод намешавад (сервер 422 rfq_transition_invalid медод)",
    (status) => {
      expect(names(rfqActionsFor(status, grantAll))).not.toContain("recordResponse");
    }
  );

  it.each(["issued", "responses_pending"] as const)("аз %s пешниҳод мешавад", (status) => {
    expect(names(rfqActionsFor(status, grantAll))).toContain("recordResponse");
  });
});

describe("PR: rejected/draft", () => {
  it("аз rejected submit пешниҳод намешавад (PR_TRANSITIONS[rejected]={draft,cancelled})", () => {
    const actions = names(requestActionsFor("rejected", grantAll));
    expect(actions).not.toContain("submit");
    expect(actions).toContain("cancel");
  });

  it("аз draft cancel ҳам пешниҳод мешавад (backend иҷозат медиҳад)", () => {
    expect(names(requestActionsFor("draft", grantAll))).toEqual(["submit", "cancel"]);
  });

  it("аз partially_sourced cancel пешниҳод намешавад (танҳо fully_sourced/closed)", () => {
    expect(names(requestActionsFor("partially_sourced", grantAll))).not.toContain("cancel");
  });
});

describe("Таъминкунанда: approved", () => {
  it("archive пешниҳод намешавад — аввал suspend/block, баъд archive", () => {
    expect(names(supplierActionsFor("approved", grantAll))).toEqual(["suspend", "block"]);
  });

  it("аз suspended archive пешниҳод мешавад (муқобилаш дуруст мемонад)", () => {
    expect(names(supplierActionsFor("suspended", grantAll))).toContain("archive");
  });
});

describe("PO: amendment", () => {
  it("аз partially_delivered ҳеҷ амал пешниҳод намешавад (amend танҳо issued аст)", () => {
    expect(orderActionsFor("partially_delivered", grantAll)).toEqual([]);
  });

  it("аз issued amend пешниҳод мешавад", () => {
    expect(names(orderActionsFor("issued", grantAll))).toContain("amend");
  });
});
