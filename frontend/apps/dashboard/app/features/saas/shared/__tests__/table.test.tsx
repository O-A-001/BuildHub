// Тестҳои ҷадвали муштараки платформаи SaaS.
//
// Ҷадвали ҳисобномаҳо аз телефон низ кушода мешавад, бинобар ин ду талабот
// ҳатмист: `<caption>` барои экранхон ва аломати `data-hide-mobile` барои
// сутунҳое, ки дар корти мобилӣ ҷой надоранд.

import React from "react";
import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import { SaasPagination, SaasTable, type SaasColumn } from "../table";
import { makeInvoice, type SaasInvoiceFixture } from "./_support";

const t = (key: string): string => translate("tg", key);

const columns: readonly SaasColumn<SaasInvoiceFixture>[] = [
  { key: "number", header: t("saas.billing.number"), render: (row) => row.number },
  { key: "status", header: t("saas.subscription.status"), render: (row) => row.status },
  {
    key: "issued",
    header: t("saas.billing.issuedAt"),
    render: (row) => row.issued_at,
    hideOnMobile: true,
  },
  { key: "amount", header: t("saas.billing.amount"), render: (row) => row.amount, numeric: true },
];

const rows = [
  makeInvoice({ id: "inv-1", number: "2026-000123" }),
  makeInvoice({ id: "inv-2", number: "2026-000124", status: "open", paid_at: null }),
];

describe("SaasTable", () => {
  it("`<caption>`-и ҳатмӣ дорад — ҷадвали беном барои экранхон тӯдаи ячейка буд", () => {
    renderWithLocale(
      <SaasTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("saas.billing.invoicesCaption")}
      />
    );

    const table = screen.getByRole("table", { name: t("saas.billing.invoicesCaption") });
    expect(table).toBeInTheDocument();
  });

  it("сутуни `hideOnMobile` дар ҳар ячейка аломати худро мегирад", () => {
    renderWithLocale(
      <SaasTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("saas.billing.invoicesCaption")}
      />
    );

    const table = screen.getByRole("table");
    // Пинҳонкунӣ дар CSS аст, вале аломат дар DOM: ҳам дар сарлавҳа ва ҳам дар
    // ҳар сатр — вагарна корти мобилӣ як сутунро мепӯшонд ва дигареро не.
    expect(table.querySelectorAll('[data-hide-mobile="1"]')).toHaveLength(1 + rows.length);
    // Сутунҳои боқимонда аломат НАДОРАНД.
    expect(table.querySelectorAll("thead [data-hide-mobile]")).toHaveLength(1);
  });

  it("ҳар ячейка нишонаи матнии сутунро барои намуди КОРТӢ дорад", () => {
    renderWithLocale(
      <SaasTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("saas.billing.invoicesCaption")}
      />
    );

    const table = screen.getByRole("table");
    // 4 сутун × 2 сатр.
    expect(table.querySelectorAll("tbody .bhsa-cell-label")).toHaveLength(columns.length * rows.length);
  });

  it("`footer` ба `<tfoot>` меафтад, на ба бадани ҷадвал", () => {
    renderWithLocale(
      <SaasTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        caption={t("saas.billing.invoicesCaption")}
        footer={
          <tr>
            <td colSpan={4}>{t("saas.billing.total")}</td>
          </tr>
        }
      />
    );

    const table = screen.getByRole("table");
    const foot = table.querySelector("tfoot");
    expect(foot).not.toBeNull();
    expect(within(foot as HTMLElement).getByText(t("saas.billing.total"))).toBeInTheDocument();
  });

  it("ҳангоми боркунии аввал скелет медиҳад, на ҷадвали холӣ", () => {
    renderWithLocale(
      <SaasTable
        columns={columns}
        rows={[]}
        rowKey={(row: SaasInvoiceFixture) => row.id}
        caption={t("saas.billing.invoicesCaption")}
        loading
        skeletonRows={3}
      />
    );

    const table = screen.getByRole("table");
    expect(table.querySelectorAll("tbody tr")).toHaveLength(3);
    expect(table.querySelectorAll(".bhsa-skeleton").length).toBeGreaterThan(0);
  });
});

describe("SaasPagination", () => {
  it("бе сатр умуман render намешавад", () => {
    renderWithLocale(
      <SaasPagination page={1} pageCount={1} count={0} pageSize={25} onPage={() => undefined} />
    );
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("фосилаи сатрҳо ва тугмаҳои марзиро дуруст мебандад", () => {
    renderWithLocale(
      <SaasPagination page={1} pageCount={3} count={57} pageSize={25} onPage={() => undefined} />
    );

    expect(
      screen.getByText(`${t("saas.common.showing")}: 1–25 ${t("saas.common.of")} 57`)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: t("saas.common.previous") })).toBeDisabled();
    expect(screen.getByRole("button", { name: t("saas.common.next") })).toBeEnabled();
  });
});
