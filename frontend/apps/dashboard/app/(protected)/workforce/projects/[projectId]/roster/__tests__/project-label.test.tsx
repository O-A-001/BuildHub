// Тестҳои сарлавҳаи `/workforce/projects/[projectId]/roster`.
//
// *** ЧИ ЧИЗ ИН ҶО ҲИМОЯ МЕШАВАД ***
// Сарлавҳа UUID-и ПУРРАи лоиҳаро чоп мекард
// (`Лоиҳа: 7f3c2a91-4d5e-4b6a-8c1d-9e0f1a2b3c4d`) — 36 аломати хонданашаванда,
// ки дар 390px сатрро мешикаст. Ин ҳамон қоидаеро вайрон мекард, ки худи
// модул эълон кардааст: `features/workforce/people/safety-views.tsx` —
// «ҳеҷ гоҳ UUID-и ПУРРА».
//
// `project_name` аллакай дар ҲАР сатри roster аз serializer меояд
// (`backend/apps/workforce/serializers_assignment.py`), саҳифа онро танҳо
// истифода намебурд.

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../../../components/__tests__/_harness/nextNavigation";
import {
  makeAuthState,
  type ClientStub,
} from "../../../../../../components/__tests__/_harness/stubs";
import {
  makeTeamAssignment,
  makeWorkerAssignment,
  makeWorkforceClient,
  type RouteHandler,
} from "../../../../../../features/workforce/operations/__tests__/_support";
import RosterPage from "../page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

/** UUID-и ВОҚЕИИ 36-аломата — маҳз ҳамон чизе, ки набояд ба экран барояд. */
const PROJECT_UUID = "7f3c2a91-4d5e-4b6a-8c1d-9e0f1a2b3c4d";
const ROSTER = `/workforce/projects/${PROJECT_UUID}/roster/`;

function setup(handler: RouteHandler): void {
  const { client } = makeWorkforceClient({ [ROSTER]: handler });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
}

beforeEach(() => {
  resetNavigation(`/workforce/projects/${PROJECT_UUID}/roster`);
  setTestParams({ projectId: PROJECT_UUID });
  auth.state = null;
});

describe("roster: сарлавҳа", () => {
  it("НОМи лоиҳаро нишон медиҳад, на UUID-и пурра", async () => {
    setup(() => ({
      project_id: PROJECT_UUID,
      workers: [makeWorkerAssignment({ project: PROJECT_UUID, project_name: "Бинои Сомониён" })],
      teams: [makeTeamAssignment({ project: PROJECT_UUID, project_name: "Бинои Сомониён" })],
    }));
    renderWithLocale(<RosterPage />);

    expect(
      await screen.findByText(`${t("workforce.common.field.project")}: Бинои Сомониён`)
    ).toBeInTheDocument();
    // Худи UUID набояд ба матни намоён барояд.
    expect(screen.queryByText(new RegExp(PROJECT_UUID))).not.toBeInTheDocument();
  });

  it("сатри ХОЛӢ ба UUID-и КӮТОҲ бармегардад, на ба пурра", async () => {
    setup(() => ({ project_id: PROJECT_UUID, workers: [], teams: [] }));
    renderWithLocale(<RosterPage />);

    expect(
      await screen.findByText(`${t("workforce.common.field.project")}: 7f3c2a91`)
    ).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(PROJECT_UUID))).not.toBeInTheDocument();
  });

  it("агар танҳо даста бошад, ном аз сатри даста гирифта мешавад", async () => {
    setup(() => ({
      project_id: PROJECT_UUID,
      workers: [],
      teams: [makeTeamAssignment({ project: PROJECT_UUID, project_name: "Маҷмааи Рӯдакӣ" })],
    }));
    renderWithLocale(<RosterPage />);

    expect(
      await screen.findByText(`${t("workforce.common.field.project")}: Маҷмааи Рӯдакӣ`)
    ).toBeInTheDocument();
  });

  it("UUID-и пурра ҳамоно дар `title` мемонад — нусхабардорӣ гум намешавад", async () => {
    setup(() => ({
      project_id: PROJECT_UUID,
      workers: [makeWorkerAssignment({ project: PROJECT_UUID, project_name: "Бинои Сомониён" })],
      teams: [],
    }));
    renderWithLocale(<RosterPage />);

    const meta = await screen.findByText(
      `${t("workforce.common.field.project")}: Бинои Сомониён`
    );
    expect(meta).toHaveAttribute("title", PROJECT_UUID);
  });
});
