// Бахши «Шартнома»-и саҳифаи ЯК квартира — се ҳолати ҶУДО (Phase 16).
//
// *** ЧАРО ФАЙЛИ АЛОҲИДА ***
// `app/components/__tests__/propertyDetail.test.tsx` тамоми саҳифаро месанҷад
// («ҳеҷ UUID дар DOM», планировка, молия, қабул). Ин ҷо танҳо ЯК савол аст:
// вақте шакли `contract` ғайричашмдошт мешавад, экран чӣ мегӯяд. То ин ҷо
// ҷавоб «ҳоло ягон шартнома кушода нашудааст» буд — яъне ҳамон синфи ваъдаи
// дурӯғ, ки Phase 16 барояш вуҷуд дорад, аз backend ба клиент кӯчида буд.

import React from "react";
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import PropertyDetailPage from "../page";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { installFetch } from "../../../../components/__tests__/_harness/portalFetch";
import {
  FAKE_CONTRACT_ID,
  FAKE_PROPERTY_ID,
  fakeBalance,
  fakeMe,
  fakePropertyDetail,
  moneyText,
  page,
  renderPortal,
} from "../../../../components/__tests__/_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
  "/portal/balance/": { status: 200, body: fakeBalance() },
  "/portal/progress/": { status: 200, body: page([]) },
  "/portal/handover/": { status: 200, body: page([]) },
};

const DETAIL_PATH = `/portal/properties/${FAKE_PROPERTY_ID}/`;

/** Бахши `contract` дар шакли КОРИИ худ — `PortalContractListSerializer`. */
const CONTRACT_BLOCK = {
  id: FAKE_CONTRACT_ID,
  contract_number: "CSC-2026-000003",
  external_number: "",
  contract_type: "sale_contract",
  status: "awaiting_signature",
  currency: "TJS",
  contract_value: "500000.00",
  signed_date: null,
  effective_date: "2026-09-01",
  version: 1,
  unit_number: "12",
  project_name: "Сафед Дара",
};

/**
 * Ҷавоби квартира бо бахши `contract`-и додашуда.
 *
 * `as never` ҚАСДАН аст: маҳз шакли ҒАЙРИЧАШМДОШТ санҷида мешавад ва тип он
 * шаклҳоро иҷозат намедиҳад — вале сервер онҳоро фиристода метавонад.
 */
function withContract(contract: unknown) {
  return fakePropertyDetail({ contract: contract as never });
}

async function awaitContractSection(): Promise<void> {
  await screen.findByRole("heading", { name: t("customerPortal.properties.section.contract") });
}

describe("property detail — contract block", () => {
  beforeEach(() => {
    resetNavigation(`/properties/${FAKE_PROPERTY_ID}`);
    setTestParams({ propertyId: FAKE_PROPERTY_ID });
  });

  it("says the contract is missing for THIS apartment, not the global sentence", async () => {
    // Матни `customerPortal.contracts.empty` ГЛОБАЛӢ аст («шумо ягон шартнома
    // надоред») ва дар саҳифаи як квартира дурӯғ мебуд: харидор метавонад
    // барои квартираи дигар шартнома дошта бошад.
    installFetch({ ...SESSION, [DETAIL_PATH]: { status: 200, body: fakePropertyDetail() } });
    renderPortal(<PropertyDetailPage />);
    await awaitContractSection();

    expect(screen.getByText(t("customerPortal.properties.contract.empty"))).toBeInTheDocument();
    expect(screen.queryByText(t("customerPortal.contracts.empty"))).not.toBeInTheDocument();
    // Ҳолати ХАТО нест — ин ҳолати ВОҚЕИИ домен аст.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reads the money when the server sends a decimal string", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: { status: 200, body: withContract(CONTRACT_BLOCK) },
    });
    renderPortal(<PropertyDetailPage />);
    await awaitContractSection();

    expect(screen.getByText(moneyText("tg", "500000.00", "TJS"))).toBeInTheDocument();
    expect(screen.getByText("CSC-2026-000003")).toBeInTheDocument();
  });

  it("reads the money when the server sends a JSON number", async () => {
    // `COERCE_DECIMAL_TO_STRING` дар `REST_FRAMEWORK`-и лоиҳа эълон нашудааст:
    // як сатри танзимот кофист, ки ҳамин майдон рақам шавад. То ин ҷо ҳамон
    // сатр бахши шартномаро ба «шартнома нест» табдил медод, дар ҳоле ки
    // саҳифаи `/contracts` ҳамон шартномаро нишон медод.
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: withContract({ ...CONTRACT_BLOCK, contract_value: 500000.5 }),
      },
    });
    renderPortal(<PropertyDetailPage />);
    await awaitContractSection();

    expect(screen.getByText(moneyText("tg", "500000.5", "TJS"))).toBeInTheDocument();
    // Ҳеҷ «шартнома нест» ва ҳеҷ хато.
    expect(
      screen.queryByText(t("customerPortal.properties.contract.empty"))
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an error, not «no contract», when the shape really does not match", async () => {
    // Маблағ на сатр аст ва на рақам — шаклро нафаҳмидем. Хомӯш «шартнома
    // нест» гуфтан маҳз ҳамон ваъдаи дурӯғ мебуд.
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: withContract({ ...CONTRACT_BLOCK, contract_value: { amount: "500000.00" } }),
      },
    });
    renderPortal(<PropertyDetailPage />);
    await awaitContractSection();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.properties.contract.error"));
    expect(
      screen.queryByText(t("customerPortal.properties.contract.empty"))
    ).not.toBeInTheDocument();
    // Роҳи «Шартномаҳои ман» ҳатто дар ҳолати хато мемонад — маҳз он ҷо
    // харидор ҳамон шартномаро мебинад.
    expect(
      screen.getByRole("link", { name: t("customerPortal.contracts.title") })
    ).toHaveAttribute("href", "/contracts");
    // Ҳеҷ калиди тарҷуманашуда ва ҳеҷ коди хом дар ҷумлаи хато.
    expect(alert.textContent ?? "").not.toContain("customerPortal.");
  });

  it("shows an error when a required text field is missing", async () => {
    installFetch({
      ...SESSION,
      [DETAIL_PATH]: {
        status: 200,
        body: withContract({ ...CONTRACT_BLOCK, contract_number: 3 }),
      },
    });
    renderPortal(<PropertyDetailPage />);
    await awaitContractSection();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.properties.contract.error")
    );
  });
});
