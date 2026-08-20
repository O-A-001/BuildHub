// Сессияҳои дастгирӣ: `read_only` пешфарз фаъол, TTL > 60 фиристода намешавад.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { translate } from "@buildhub/i18n";
import type { PlatformRole } from "@buildhub/types";
import PlatformLayout from "../../(platform)/layout";
import SupportSessionsPage from "../../(platform)/support-sessions/page";
import { resetNavigation } from "./_harness/nextNavigation";
import {
  installFetch,
  page,
  platformSession,
  type FakeRoutes,
  type InstalledFetch,
} from "./_harness/platformFetch";
import {
  FAKE_COMPANY_ID,
  FAKE_USER_ID,
  fakeCompanyDetail,
  fakeCompanyRow,
  fakeDashboard,
  fakeSupportSession,
  renderPlatform,
} from "./_harness/render";

const tg = (key: string): string => translate("tg", key);

function mount(extra: FakeRoutes = {}, role: PlatformRole = "super_admin"): InstalledFetch {
  const fetchState = installFetch({
    ...platformSession({ dashboard: { status: 200, body: fakeDashboard() }, role }),
    "/platform/support-sessions/": page([fakeSupportSession()]),
    // Ҳарду майдони калидии форма ҳоло ИНТИХОБГАРанд: рӯйхати ширкатҳо аз
    // `GET /platform/companies/` меояд ва рӯйхати корбарони ҳадаф аз
    // `GET /platform/companies/{id}/`. Бе ин ду роҳ форма холӣ мемонд ва
    // тест «тугма кор намекунад»-ро ҳамчун рафтори дуруст мехонд.
    "/platform/companies/": page([fakeCompanyRow()]),
    [`/platform/companies/${FAKE_COMPANY_ID}/`]: {
      status: 200,
      body: fakeCompanyDetail(),
    },
    ...extra,
  });
  renderPlatform(
    <PlatformLayout>
      <SupportSessionsPage />
    </PlatformLayout>
  );
  return fetchState;
}

/**
 * Формаро пур мекунад — сабаб ҳатмист, боқӣ пешфарз мемонад.
 *
 * Ширкат ва корбари ҳадаф дигар матни озод НЕСТАНД: онҳо интихобгаранд ва
 * рӯйхати корбарон танҳо ПАС аз интихоби ширкат меояд — бинобар ин тест
 * ҳамон тартибро нигоҳ медорад ва пайдо шудани вариантро интизор мешавад.
 */
async function fillForm(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const company = await screen.findByLabelText(tg("platform.support.form.company"));
  await waitFor(() => {
    expect(within(company).getByRole("option", { name: "Сохтмони Наврӯз" })).toBeInTheDocument();
  });
  await user.selectOptions(company, FAKE_COMPANY_ID);

  const target = screen.getByLabelText(tg("platform.support.form.targetUser"));
  await waitFor(() => {
    expect(within(target).getByRole("option", { name: "owner@navruz.tj" })).toBeInTheDocument();
  });
  await user.selectOptions(target, FAKE_USER_ID);

  await user.type(screen.getByLabelText(/Сабаб/), "TICKET-4821");
}

describe("platform support sessions", () => {
  beforeEach(() => {
    resetNavigation("/support-sessions");
  });

  it("keeps `read-only` checked by default", async () => {
    // Пешфарзи сервер низ `True` аст, вале такя ба пешфарзи НОАЁН барои
    // майдоне, ки «хондан ё навиштан дар ҳисоби бегона»-ро ҳал мекунад,
    // қобили қабул нест.
    mount();
    expect(await screen.findByLabelText(tg("platform.support.form.readOnly"))).toBeChecked();
  });

  it("sends read_only explicitly in the request body", async () => {
    const fetchState = mount({
      "/platform/support-sessions/": (body) =>
        body === undefined
          ? page([fakeSupportSession()])
          : { status: 201, body: { session: fakeSupportSession(), access: "a", refresh: "r", expires_at: "2026-08-12T10:00:00Z", max_ttl_minutes: 60 } },
    });

    const user = userEvent.setup();
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: tg("platform.support.form.submit") }));

    await waitFor(() => {
      const posts = fetchState
        .matching("/platform/support-sessions/")
        .filter((call) => call.method === "POST");
      expect(posts.length).toBe(1);
      expect(posts[0]?.body).toMatchObject({ read_only: true, ttl_minutes: 30 });
    });
  });

  it("never sends a TTL above the 60-minute bound", async () => {
    // Дархости кушодани сессия дар scope-и `platform_impersonate` меравад —
    // сахттарин throttle-и система. Дархости пешакӣ маҳкум оператороро дар
    // лаҳзаи зарурӣ бе имконият мемонад.
    const fetchState = mount();

    const user = userEvent.setup();
    await fillForm(user);
    const ttl = screen.getByLabelText(tg("platform.support.form.ttl"));
    await user.clear(ttl);
    await user.type(ttl, "120");
    await user.click(screen.getByRole("button", { name: tg("platform.support.form.submit") }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(tg("platform.errors.support_session_ttl_invalid"));
    expect(
      fetchState
        .matching("/platform/support-sessions/")
        .filter((call) => call.method === "POST")
    ).toEqual([]);
  });

  it("keeps the submit button disabled without a reason", async () => {
    const fetchState = mount();
    await screen.findByLabelText(tg("platform.support.form.company"));

    expect(
      screen.getByRole("button", { name: tg("platform.support.form.submit") })
    ).toBeDisabled();
    expect(
      fetchState
        .matching("/platform/support-sessions/")
        .filter((call) => call.method === "POST")
    ).toEqual([]);
  });

  it("always shows the recording warning", async () => {
    // Ин на «матни ёрирасон», балки қисми модели амниятист: оператор бояд
    // пеш аз ҳар зарба бидонад, ки амали ӯ ном ва мӯҳлат дорад.
    mount();
    expect(await screen.findByText(tg("platform.support.notice"))).toBeInTheDocument();
    expect(screen.getByText(tg("platform.support.readOnlyNotice"))).toBeInTheDocument();
  });

  it("lists the sessions with their mode and state", async () => {
    mount();
    const reasonCell = await screen.findByText("TICKET-4821");
    // Ҷустуҷӯ дар доираи ҶАДВАЛ маҳдуд мешавад: матни «Танҳо хондан» ҳам дар
    // сутуни «Реҷа» ва ҳам дар нишонаи checkbox-и форма ҳаст, ва
    // `getByText`-и глобалӣ ду унсур меёфт.
    const row = reasonCell.closest("tr");
    expect(row).not.toBeNull();
    expect(row).toHaveTextContent(tg("platform.support.mode.readOnly"));
    expect(row).toHaveTextContent(tg("platform.support.state.live"));
  });

  it("disables «end session» for a session that is no longer live", async () => {
    mount({
      "/platform/support-sessions/": page([
        fakeSupportSession({ is_live: false, revoked_at: "2026-08-12T09:50:00Z" }),
      ]),
    });
    await screen.findByText("TICKET-4821");
    expect(
      screen.getByRole("button", { name: tg("platform.support.action.end") })
    ).toBeDisabled();
  });

  // --- моликияти сессия ------------------------------------------------------
  // Сервер аз ин мавҷ сессияро танҳо ба СОҲИБ ё `super_admin` мебандад.
  // Ду тести зерин ҳамон қоидаро дар UI мехкӯб мекунанд — оператор набояд
  // тугмаеро занад, ки ҳатман 403 медиҳад.
  it("disables «end session» for another operator's live session", async () => {
    // `fakeSupportSession().actor_id` оператори БЕГОНА аст, ва `platform/me/`
    // -и harness корбари `u-1`-ро бармегардонад.
    mount({}, "support");
    await screen.findByText("TICKET-4821");

    const button = screen.getByRole("button", { name: tg("platform.support.action.end") });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", tg("platform.support.action.endDenied"));
  });

  it("keeps «end session» for the operator who opened it", async () => {
    mount(
      { "/platform/support-sessions/": page([fakeSupportSession({ actor_id: "u-1" })]) },
      "support"
    );
    await screen.findByText("TICKET-4821");

    expect(
      screen.getByRole("button", { name: tg("platform.support.action.end") })
    ).toBeEnabled();
  });

  it("keeps the super admin safety valve on a foreign session", async () => {
    mount({}, "super_admin");
    await screen.findByText("TICKET-4821");

    expect(
      screen.getByRole("button", { name: tg("platform.support.action.end") })
    ).toBeEnabled();
  });
});
