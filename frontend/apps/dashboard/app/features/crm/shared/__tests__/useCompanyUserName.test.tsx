// Регрессия: масъул ҳамчун НОМ, на ҳамчун UUID.
//
// КАМБУДИИ ВОҚЕӢ. Serializer-ҳои ТАФСИЛОТи CRM (`LeadSerializer`,
// `ContactSerializer`, `ReservationSerializer`) дар майдони `assigned_to` танҳо
// идентификатори корбарро медиҳанд — ҳеҷ `assigned_to_name` он ҷо нест (он
// танҳо дар serializer-и РӮЙХАТ ҳаст). Саҳифаҳои тафсилот ҳамон қиматро
// БЕВОСИТА чоп мекарданд, бинобар ин корбар дар сатри «Масъул» сатри
// `83d1ed0d-9cc9-4988-86c3-fcff2d9194d7`-ро медид.
//
// Ин тест ҳарду тарафи қарордодро мебандад: ID -> ном, ва фолбэки бехатар
// (ID-и номаълум ва `null`).

import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import {
  clearCompanyUserNamesCache,
  useCompanyUserNames,
} from "../hooks/useCompanyUserName";

const OWNER_ID = "83d1ed0d-9cc9-4988-86c3-fcff2d9194d7";
const AGENT_ID = "0f2f2b8f-1c1e-4d3a-9c4a-6f6a1b2c3d4e";

const memberships = vi.fn();

vi.mock("@buildhub/auth", () => ({
  useAuth: () => ({
    client: { memberships },
    companyId: "company-1",
  }),
}));

beforeEach(() => {
  clearCompanyUserNamesCache();
  memberships.mockReset();
  memberships.mockResolvedValue({
    count: 2,
    next: null,
    previous: null,
    results: [
      { id: "m1", status: "active", user: { id: OWNER_ID, email: "owner@demo.test", full_name: "Demo Owner" } },
      { id: "m2", status: "active", user: { id: AGENT_ID, email: "agent@demo.test", full_name: "" } },
    ],
  });
});

describe("useCompanyUserNames", () => {
  it("ID-и корбарро ба номи намоён табдил медиҳад", async () => {
    const { result } = renderHook(() => useCompanyUserNames("—"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.label(OWNER_ID)).toBe("Demo Owner");
    // Ном холӣ бошад — почта, на UUID.
    expect(result.current.label(AGENT_ID)).toBe("agent@demo.test");
  });

  it("`null`-ро ба фолбэки додашуда табдил медиҳад", async () => {
    const { result } = renderHook(() => useCompanyUserNames("Нишон дода нашудааст"));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.label(null)).toBe("Нишон дода нашудааст");
    expect(result.current.label("")).toBe("Нишон дода нашудааст");
  });

  it("ID-и номаълумро ҳамон тавр бармегардонад — саҳифа холӣ намемонад", async () => {
    const { result } = renderHook(() => useCompanyUserNames("—"));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.label("00000000-0000-4000-8000-000000000000")).toBe(
      "00000000-0000-4000-8000-000000000000"
    );
  });

  it("рӯйхатро ЯК бор мепурсад — ҳар сатри ҷадвал дархости худро намезанад", async () => {
    const first = renderHook(() => useCompanyUserNames("—"));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    const second = renderHook(() => useCompanyUserNames("—"));
    await waitFor(() => expect(second.result.current.loading).toBe(false));

    expect(memberships).toHaveBeenCalledTimes(1);
    expect(second.result.current.label(OWNER_ID)).toBe("Demo Owner");
  });

  it("хатои шабака саҳифаро намекушад — ID ҳамчун фолбэк мемонад", async () => {
    memberships.mockRejectedValue(new Error("network down"));
    const { result } = renderHook(() => useCompanyUserNames("—"));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.label(OWNER_ID)).toBe(OWNER_ID);
  });
});
