// Регрессия: мизи корӣ канали realtime-ро БЕДОР мекунад.
//
// КАМБУДИИ ВОҚЕӢ. Қабати CRM `configureCrmRealtime` мекунад, вале худи пайваст
// танҳо он гоҳ кушода мешавад, ки ҳадди аққал ЯК компонент онро талаб кунад
// (`CrmRealtimeConnection.open` дар `users === 0` фавран бармегардад). Дар мизи
// корӣ ҳеҷ компонент обуна намешуд, бинобар ин:
//   * socket дар саҳифаи асосии CRM УМУМАН кушода намешуд;
//   * лентаи «ҳозир чӣ шуд» ба суратгирии лаҳзаи кушодан табдил меёфт — ҳамкор
//     сатр месохт, вале экрани кушода то навсозии дастӣ кӯҳна мемонд.
//
// Тест ба ҷои DOM ба ҚАРОРДОД такя мекунад: компонент бояд обуна кунад ва
// ҳангоми рӯйдод дархостро ТАКРОР кунад.

import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, waitFor } from "@testing-library/react";

const subscribers: ((event: unknown) => void)[] = [];
const subscribe = vi.fn((prefix: string, handler: (event: unknown) => void) => {
  subscribers.push(handler);
  return () => undefined;
});
const reload = vi.fn();
const timeline = vi.fn();

vi.mock("../../shared", async () => {
  const actual = await vi.importActual<Record<string, unknown>>("../../shared");
  return {
    ...actual,
    // `CrmTimeline` бе provider render намешавад — ин ҷо он аҳамият надорад.
    CrmTimeline: () => null,
    useCrmQuery: () => ({ data: null, loading: false, error: null, reload }),
    useCrmRealtimeEvent: (prefix: string, handler: () => void) => {
      subscribe(prefix, handler);
    },
  };
});

vi.mock("@buildhub/auth", () => ({
  useAuth: () => ({ client: { crm: { analytics: { timeline } } } }),
}));

vi.mock("../../../../locale", () => ({
  useLocale: () => ({ t: (key: string) => key, locale: "tg" }),
}));

vi.mock("../../analytics/PanelState", () => ({
  AnalyticsPanel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import { DashboardEvents } from "../DashboardEvents";

const filters = {
  filters: {
    date_from: "",
    date_to: "",
    project: "",
    building: "",
    sales_team: "",
    assigned_to: "",
    lead_source: "",
    deal_stage: "",
  },
} as never;

beforeEach(() => {
  subscribers.length = 0;
  subscribe.mockClear();
  reload.mockClear();
});

describe("DashboardEvents — realtime", () => {
  it("ба ҲАМАИ рӯйдодҳо обуна мешавад", () => {
    render(<DashboardEvents filters={filters} />);
    expect(subscribe).toHaveBeenCalledTimes(1);
    // Префикси холӣ = ҳама доменҳо: лента маҳз ҳамаро ҷамъ мекунад.
    expect(subscribe.mock.calls[0]?.[0]).toBe("");
  });

  it("ҳангоми рӯйдод лентаро аз нав мехонад", async () => {
    render(<DashboardEvents filters={filters} />);
    expect(reload).not.toHaveBeenCalled();

    subscribers[0]?.({ event: "lead.created" });
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });
});
