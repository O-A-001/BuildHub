// РЕГРЕССИЯ: ҷадвалҳои варақаҳои корманд UUID-и ХОМ нишон медоданд —
// сутуни «Лоиҳа» дар «Таъинот» `row.project`-ро ва сутуни «Малака» дар
// «Малакаҳо» `row.skill`-ро айнан чоп мекард. Ҳоло serializer `project_name`
// ва `skill_name` медиҳад (ҳамон намунаи `worker_display`).

import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import type { AuthState } from "@buildhub/auth";
import { translate } from "@buildhub/i18n";
import { renderWithLocale } from "../../../../components/__tests__/_harness/render";
import {
  resetNavigation,
  setTestParams,
} from "../../../../components/__tests__/_harness/nextNavigation";
import { makeAuthState, type ClientStub } from "../../../../components/__tests__/_harness/stubs";
import {
  makeWorker,
  makeWorkforceClient,
  paginated,
  type RouteHandler,
} from "../../../../features/workforce/people/__tests__/_support";
import WorkforceWorkerDetailPage from "../[workerId]/page";

const auth: { state: AuthState | null } = { state: null };

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (auth.state === null) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const t = (key: string): string => translate("tg", key);

const WORKER = "/workforce/workers/wrk-1/";
const ADDRESSES = "/workforce/worker-addresses/";
const EMERGENCY = "/workforce/worker-emergency-contacts/";
const ASSIGNMENTS = "/workforce/worker-assignments/";
const SKILLS = "/workforce/worker-skills/";

const PROJECT_ID = "3c9d1a77-5b21-4c8e-9f10-77aa22bb33cc";
const SKILL_ID = "8e21bb04-1122-4f33-9c44-55dd66ee77ff";
const PROJECT_NAME = "Бинои Сомониён";
const SKILL_NAME = "Кафшергарӣ";

function setup(handlers: Record<string, RouteHandler>): void {
  const { client } = makeWorkforceClient({
    [WORKER]: () => makeWorker(),
    [ADDRESSES]: () => paginated([]),
    [EMERGENCY]: () => paginated([]),
    ...handlers,
  });
  auth.state = makeAuthState({
    client: client as unknown as ClientStub,
    permissions: ["workforce.view"],
  });
}

/** Ба варақаи дилхоҳ мегузарад (варақаҳо `role="tab"` доранд). */
async function openTab(id: string): Promise<void> {
  const tab = await screen.findByRole("tab", { name: t(`workforce.workers.tab.${id}`) });
  fireEvent.click(tab);
}

beforeEach(() => {
  resetNavigation("/workforce/workers/wrk-1");
  setTestParams({ workerId: "wrk-1" });
  auth.state = null;
});

describe("варақаҳои корманд номҳоро нишон медиҳанд, на UUID", () => {
  it("«Таъинот»: сутуни лоиҳа НОМи лоиҳаро нишон медиҳад", async () => {
    setup({
      [ASSIGNMENTS]: () =>
        paginated([
          {
            id: "wa-1",
            worker: "wrk-1",
            worker_display: "Салим Раҳимов",
            worker_number: "WRK-000001",
            project: PROJECT_ID,
            project_name: PROJECT_NAME,
            building: null,
            wbs_node: null,
            task: null,
            location: null,
            trade: null,
            trade_code: null,
            start_date: "2026-08-01",
            end_date: null,
            supervisor: null,
            status: "active",
            allocation_percent: 100,
            created_by: null,
            updated_by: null,
            archived_at: null,
            created_at: "2026-08-01T10:00:00Z",
            updated_at: "2026-08-01T10:00:00Z",
            row_version: 1,
          },
        ]),
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await openTab("assignments");

    const table = await screen.findByRole("table");
    expect(within(table).getByText(PROJECT_NAME)).toBeInTheDocument();
    expect(within(table).queryByText(PROJECT_ID)).toBeNull();
  });

  it("«Малакаҳо»: сутуни малака НОМи малакаро нишон медиҳад", async () => {
    setup({
      [SKILLS]: () =>
        paginated([
          {
            id: "ws-1",
            worker: "wrk-1",
            skill: SKILL_ID,
            skill_name: SKILL_NAME,
            level: "senior",
            verified: true,
            verified_by: null,
            verified_at: null,
            notes: "",
            archived_at: null,
            created_at: "2026-08-01T10:00:00Z",
            updated_at: "2026-08-01T10:00:00Z",
            row_version: 1,
          },
        ]),
    });
    renderWithLocale(<WorkforceWorkerDetailPage />);
    await openTab("skills");

    const table = await screen.findByRole("table");
    expect(within(table).getByText(SKILL_NAME)).toBeInTheDocument();
    expect(within(table).queryByText(SKILL_ID)).toBeNull();
  });
});
