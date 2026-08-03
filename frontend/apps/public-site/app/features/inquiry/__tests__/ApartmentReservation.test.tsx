// Васли формаи банд ба саҳифаи тафсилот (Phase 4.9 -> 4.6).
//
// Мебандад:
//   * гейти `features.reservations` — бе он бахш умуман вуҷуд надорад;
//   * роҳи ВОҚЕИИ шабака: `POST …/reservation-requests/` бо `apartment`-и
//     дуруст. Маҳз ҳамин чиз пеш аз ислоҳ ҲЕҶ ГОҲ иҷро намешуд;
//   * рӯйдоди `reservation_request_submit` бо сарчашмаи `apartment_detail`;
//   * идемпотентӣ ва antispam-и МАВҶУДА кор мекунанд (калид дар дархост,
//     майдони дом фиристода мешавад) — нусхаи нав сохта нашудааст;
//   * дастрасӣ (axe).

import axe from "axe-core";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PublicFeatures } from "../../../../lib/types";
import type {
  ApartmentAnalytics,
  ApartmentAnalyticsInput,
  PublicModuleAnalyticsEvent,
} from "../../../../lib/analytics";
import { makeBootstrap, renderWithTenant } from "../../../components/__tests__/_harness/fixtures";
import { ApartmentReservation } from "../ApartmentReservation";
import { INQUIRY_MESSAGES, INQ } from "../messages";

const tg = (key: string): string => INQUIRY_MESSAGES.tg[key] as string;

const SUCCESS = {
  reference: "RES-2026-000042",
  status: "received",
  message_key: "public.inquiry.success.message",
  next_steps: ["public.inquiry.success.step.review"],
};

function mockFetch(status = 201, body: unknown = SUCCESS) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** Қабати рӯйдодҳои сохта: дар муҳити тест қабати воқеӣ ҳамеша хомӯш аст. */
function fakeAnalytics(): {
  analytics: ApartmentAnalytics;
  calls: Array<{ event: PublicModuleAnalyticsEvent; input: ApartmentAnalyticsInput }>;
} {
  const calls: Array<{ event: PublicModuleAnalyticsEvent; input: ApartmentAnalyticsInput }> = [];
  const noop = (): void => {};
  return {
    calls,
    analytics: {
      enabled: true,
      providers: [],
      catalogView: noop,
      filterApply: noop,
      filterClear: noop,
      sortChange: noop,
      viewModeChange: noop,
      cardImpression: noop,
      cardClick: noop,
      phoneClick: noop,
      track: (event, input) => {
        calls.push({ event, input });
        return true;
      },
      resetImpressions: noop,
    },
  };
}

function renderReservation(
  features: Partial<PublicFeatures> = { reservations: true },
  props: Partial<React.ComponentProps<typeof ApartmentReservation>> = {},
) {
  const bootstrap = makeBootstrap();
  bootstrap.features = { ...bootstrap.features, ...features };
  return renderWithTenant(<ApartmentReservation apartment="apt-101" {...props} />, {
    bootstrap,
    locale: "tg",
    prefix: "/c/demo",
  });
}

function openForm() {
  fireEvent.click(screen.getByTestId("apartment-reservation-open"));
}

function fillValidForm() {
  fireEvent.change(screen.getByLabelText(new RegExp(tg(INQ.name))), {
    target: { value: "Аҳмад Раҳимов" },
  });
  fireEvent.change(screen.getByLabelText(new RegExp(tg(INQ.phone))), {
    target: { value: "+992 44 600 61 61" },
  });
  fireEvent.click(screen.getByLabelText(tg(INQ.consent)));
}

/** Баданаи n-умин даъвати `fetch` ҳамчун объект. */
function requestBody(fetchMock: ReturnType<typeof vi.fn>, index = 0): Record<string, unknown> {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`fetch #${index} даъват нашуд`);
  const init = call[1] as RequestInit;
  return JSON.parse(String(init.body)) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ApartmentReservation", () => {
  it("бе feature-и `reservations` тамоман render намешавад", () => {
    const { container } = renderReservation({ reservations: false });
    expect(container.textContent).toBe("");
  });

  it("бе slug-и квартира тамоман render намешавад", () => {
    const { container } = renderReservation({ reservations: true }, { apartment: "  " });
    expect(container.textContent).toBe("");
  });

  it("бо feature-и фаъол сарлавҳа ва тугмаи кушодан медиҳад", () => {
    renderReservation();
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(tg(INQ.reservationTitle));
    expect(screen.getByTestId("apartment-reservation-open")).toHaveTextContent(
      tg(INQ.submitReservation),
    );
    // То кушодан форма дар DOM нест — саҳифа бо форма вазнин намешавад.
    expect(screen.queryByTestId("inquiry-form")).toBeNull();
  });

  it("пас аз кушодан огоҳии «ин ҳанӯз банд нест»-ро нишон медиҳад", () => {
    renderReservation();
    openForm();
    expect(screen.getByTestId("inquiry-form")).toBeInTheDocument();
    expect(screen.getByText(tg(INQ.reservationNotice))).toBeInTheDocument();
  });

  it("ФИРИСТОДАН ба endpoint-и `/reservation-requests/` меравад, на ба `/inquiries/`", async () => {
    const fetchMock = mockFetch();
    renderReservation();
    openForm();
    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const url = String(fetchMock.mock.calls[0]?.[0]);
    expect(url).toContain("/api/public/v1/reservation-requests/");
    expect(url).not.toContain("/inquiries/");
    expect(url).toContain("locale=tg");
  });

  it("квартираро ҳамроҳи дархост мебарад (lead-и CRM бе он бемаъно аст)", async () => {
    const fetchMock = mockFetch();
    renderReservation();
    openForm();
    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = requestBody(fetchMock);
    expect(body.apartment).toBe("apt-101");
    expect(body.consent).toBe(true);
    // Майдонҳои маҳз ҳамин навъи форма.
    expect(body.financing_type).toBe("unknown");
    expect(body.preferred_contact_time).toBe("any");
  });

  it("идемпотентӣ ва майдони доми МАВҶУДА истифода мешаванд, на нусхаи нав", async () => {
    const fetchMock = mockFetch();
    renderReservation();
    openForm();
    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = requestBody(fetchMock);
    expect(typeof body.idempotency_key).toBe("string");
    expect(String(body.idempotency_key).length).toBeGreaterThanOrEqual(8);
    expect(body.company_website).toBe("");
  });

  it("натиҷаи муваффақро бо рақами истинод нишон медиҳад", async () => {
    mockFetch();
    renderReservation();
    openForm();
    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(screen.getByTestId("inquiry-success")).toBeInTheDocument());
    expect(screen.getByTestId("inquiry-reference")).toHaveTextContent("RES-2026-000042");
  });

  it("рӯйдоди `reservation_request_submit` маҳз пас аз муваффақият мепарад", async () => {
    mockFetch();
    const { analytics, calls } = fakeAnalytics();
    renderReservation({ reservations: true }, { analytics });

    openForm();
    expect(calls.map((call) => call.event)).toEqual(["inquiry_open"]);

    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));
    await waitFor(() => expect(screen.getByTestId("inquiry-success")).toBeInTheDocument());

    const submitted = calls.filter((call) => call.event === "reservation_request_submit");
    expect(submitted).toHaveLength(1);
    expect(submitted[0]?.input.source).toBe("apartment_detail");
    expect(submitted[0]?.input.apartmentId).toBe("apt-101");
  });

  it("ҳангоми нобарории сервер рӯйдоди муваффақият НАМЕПАРАД", async () => {
    mockFetch(429, { error: { code: "rate_limited", message: "" } });
    const { analytics, calls } = fakeAnalytics();
    renderReservation({ reservations: true }, { analytics });

    openForm();
    fillValidForm();
    fireEvent.submit(screen.getByTestId("inquiry-form"));

    await waitFor(() => expect(screen.getByTestId("inquiry-server-error")).toBeInTheDocument());
    expect(calls.filter((call) => call.event === "reservation_request_submit")).toEqual([]);
  });

  it("вайронии дастрасӣ надорад (форма кушода)", async () => {
    const { container } = renderReservation();
    openForm();
    const result = await axe.run(container);
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});
