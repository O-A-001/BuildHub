// Тестҳои roster-и даста: илова/хуруҷи узв аз action-ҳои даста бо
// `expected_version`-и ДАСТА; дубликат 409 `team_member_duplicate` мегирад.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  apiError,
  makeTeam,
  makeTeamMember,
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
  type TestWorkforceHttp,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceTeamDetailPage from "../[teamId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const TEAM = "/workforce/teams/team-1/";
const ADD_MEMBER = "/workforce/teams/team-1/add-member/";
const REMOVE_MEMBER = "/workforce/teams/team-1/remove-member/";
const WORKERS = "/workforce/workers/";

function setup(options: {
  permissions?: readonly string[];
  handlers?: Record<string, RouteHandler>;
} = {}): TestWorkforceHttp {
  const { client, http } = makeWorkforceClient({
    [TEAM]: () => makeTeam(),
    [WORKERS]: () =>
      paginated([
        makeWorker({ id: "wrk-9", worker_number: "WRK-000009", display_name: "Зариф Азимов" }),
      ]),
    ...options.handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: options.permissions ?? ["workforce.view", "workforce.manage_teams"],
  });
  return http;
}

beforeEach(() => {
  resetNavigation("/workforce/teams/team-1");
  setTestParams({ teamId: "team-1" });
  auth.state = null;
});

describe("roster-и даста", () => {
  it("аъзоёни фаъол render мешаванд; бе manage_teams тугмаҳо нестанд", async () => {
    setup({ permissions: ["workforce.view"] });
    renderWithLocale(<WorkforceTeamDetailPage />);

    await screen.findByRole("heading", { level: 1, name: "Бригадаи 1" });
    expect(screen.getByText("Салим Раҳимов")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t("workforce.teams.addMember") })).toBeNull();
    expect(screen.queryByRole("button", { name: t("workforce.teams.removeMember") })).toBeNull();
  });

  it("илова кардани узв: интихоби корманд ва POST add-member бо expected_version", async () => {
    const http = setup({
      handlers: {
        [ADD_MEMBER]: () => makeTeamMember({ id: "tm-2", worker: "wrk-9" }),
      },
    });
    renderWithLocale(<WorkforceTeamDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Бригадаи 1" });

    await userEvent.click(screen.getByRole("button", { name: t("workforce.teams.addMember") }));

    // Бе интихоби корманд тасдиқ баста аст.
    expect(screen.getByRole("button", { name: t("workforce.common.confirm") })).toBeDisabled();

    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-9"
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.last(ADD_MEMBER)?.body).toMatchObject({
        worker: "wrk-9",
        role: "member",
        expected_version: 3,
      });
    });

    // Пас аз муваффақият даста аз нав хонда мешавад.
    expect(
      http.requests.filter((request) => request.path === TEAM && request.method === "get").length
    ).toBeGreaterThan(1);
  });

  it("узвияти такрорӣ 409 `team_member_duplicate` — паёми доменӣ дар диалог", async () => {
    setup({
      handlers: {
        [ADD_MEMBER]: () => {
          throw apiError(409, "team_member_duplicate", { requestId: "req-dup" });
        },
      },
    });
    renderWithLocale(<WorkforceTeamDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Бригадаи 1" });

    await userEvent.click(screen.getByRole("button", { name: t("workforce.teams.addMember") }));
    await userEvent.selectOptions(
      screen.getByLabelText(new RegExp(t("workforce.common.field.worker"))),
      "wrk-9"
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    expect(
      await screen.findByText(t("workforce.errors.team_member_duplicate"))
    ).toBeInTheDocument();
  });

  it("хуруҷи узв: POST remove-member бо worker ва expected_version", async () => {
    const http = setup({
      handlers: {
        [REMOVE_MEMBER]: () =>
          makeTeamMember({ left_at: "2026-08-10" }),
      },
    });
    renderWithLocale(<WorkforceTeamDetailPage />);
    await screen.findByRole("heading", { level: 1, name: "Бригадаи 1" });

    await userEvent.click(
      screen.getByRole("button", { name: t("workforce.teams.removeMember") })
    );
    await userEvent.click(screen.getByRole("button", { name: t("workforce.common.confirm") }));

    await waitFor(() => {
      expect(http.last(REMOVE_MEMBER)?.body).toMatchObject({
        worker: "wrk-1",
        expected_version: 3,
      });
    });
  });
});
