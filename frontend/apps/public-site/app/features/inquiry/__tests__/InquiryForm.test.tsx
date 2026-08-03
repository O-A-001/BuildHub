// Формаи универсалии оммавӣ ҳамчун компонент (Phase 4.9).
//
// Мебандад:
//   * валидатсия ва хулосаи хатоҳо (`role="alert"`) бо фокус ба АВВАЛИН хато;
//   * дастрасӣ: label-и воқеӣ, `aria-describedby`, `aria-invalid`, axe;
//   * ҳимоя аз фиристодани ДУКАРАТА (клики дукарата -> як дархост);
//   * калиди идемпотентӣ дар кӯшишҳои такрорӣ ҲАМОН мемонад;
//   * ҳолати муваффақият: рақами истинод, қадамҳо ва фокус;
//   * `reference: null` рақами СОХТА нишон намедиҳад;
//   * дархости банд огоҳии «ин ҳанӯз банд нест»-ро ҲАМЕША нишон медиҳад.

import axe from "axe-core";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InquiryForm } from "../InquiryForm";
import { INQUIRY_MESSAGES, INQ, inquiryErrorKey } from "../messages";
import type { InquiryKind } from "../types";

const tg = (key: string): string => INQUIRY_MESSAGES.tg[key] as string;
const errorText = (code: string): string => tg(inquiryErrorKey(code));

const SUCCESS = {
  reference: "INQ-2026-000007",
  status: "received",
  message_key: "public.inquiry.success.message",
  next_steps: [
    "public.inquiry.success.step.review",
    "public.inquiry.success.step.call",
    "public.inquiry.success.step.keepReference",
  ],
};

interface FetchMockOptions {
  status?: number;
  body?: unknown;
  delayMs?: number;
}

function mockFetch({ status = 201, body = SUCCESS, delayMs = 0 }: FetchMockOptions = {}) {
  const fetchMock = vi.fn().mockImplementation(
    () =>
      new Promise((resolve) => {
        const response = {
          ok: status >= 200 && status < 300,
          status,
          json: async () => body,
        } as unknown as Response;
        if (delayMs > 0) setTimeout(() => resolve(response), delayMs);
        else resolve(response);
      })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderForm(kind: InquiryKind = "inquiry", props: Record<string, unknown> = {}) {
  return render(
    <InquiryForm
      kind={kind}
      locale="tg"
      t={(key) => tg(key) ?? key}
      apartment={kind === "reservation" ? "a-101" : undefined}
      {...props}
    />
  );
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

function submit() {
  fireEvent.submit(screen.getByTestId("inquiry-form"));
}

/** Баданаи JSON-и n-умин дархост (бо санҷиши ошкоро — на `!`). */
function bodyOf(fetchMock: ReturnType<typeof vi.fn>, index = 0): Record<string, unknown> {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`fetch #${index} даъват нашуд`);
  return JSON.parse(String((call[1] as RequestInit).body)) as Record<string, unknown>;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("сохт ва дастрасӣ", () => {
  it("ҳар майдон label-и воқеӣ дорад", () => {
    renderForm();
    expect(screen.getByLabelText(new RegExp(tg(INQ.name)))).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(tg(INQ.phone)))).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(tg(INQ.email)))).toBeInTheDocument();
    expect(screen.getByLabelText(tg(INQ.consent))).toBeInTheDocument();
  });

  it("шарҳи майдонро бо `aria-describedby` мебандад", () => {
    renderForm();
    const phone = screen.getByLabelText(new RegExp(tg(INQ.phone)));
    const describedBy = phone.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(tg(INQ.phoneHint));
  });

  it("майдонҳои ҳатмӣ `aria-required` доранд", () => {
    renderForm();
    expect(screen.getByLabelText(new RegExp(tg(INQ.name)))).toHaveAttribute(
      "aria-required",
      "true"
    );
    expect(screen.getByLabelText(tg(INQ.consent))).toHaveAttribute("aria-required", "true");
  });

  it("вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = renderForm();
    const result = await axe.run(container);
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("хулосаи хатоҳо низ вайронии дастрасӣ надорад (axe)", async () => {
    const { container } = renderForm();
    submit();
    const result = await axe.run(container);
    expect(result.violations.map((violation) => violation.id)).toEqual([]);
  });
});

describe("дом (honeypot)", () => {
  it("аз дарахти дастрасӣ ва ток-тартиб хориҷ аст", () => {
    const { container } = renderForm();
    const honeypot = container.querySelector("#inq-company-website") as HTMLInputElement;
    expect(honeypot).toBeTruthy();
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.getAttribute("autocomplete")).toBe("off");
    expect(honeypot.closest("[aria-hidden='true']")).toBeTruthy();
  });
});

describe("валидатсия", () => {
  it("формаи холиро намефиристад ва хулосаи хатоҳо нишон медиҳад", () => {
    const fetchMock = mockFetch();
    renderForm();
    submit();
    expect(fetchMock).not.toHaveBeenCalled();
    const summary = screen.getByTestId("inquiry-error-summary");
    expect(summary).toHaveTextContent(errorText("name.required"));
    expect(summary).toHaveTextContent(errorText("phone.required"));
    expect(summary).toHaveTextContent(errorText("consent.required"));
  });

  it("фокусро ба АВВАЛИН майдони хатодор мебарад", () => {
    mockFetch();
    renderForm();
    submit();
    expect(document.activeElement).toBe(screen.getByLabelText(new RegExp(tg(INQ.name))));
  });

  it("майдони хатодор `aria-invalid` ва матни хато мегирад", () => {
    mockFetch();
    renderForm();
    fireEvent.change(screen.getByLabelText(new RegExp(tg(INQ.phone))), {
      target: { value: "123" },
    });
    submit();
    const phone = screen.getByLabelText(new RegExp(tg(INQ.phone)));
    expect(phone).toHaveAttribute("aria-invalid", "true");
    const describedBy = phone.getAttribute("aria-describedby") ?? "";
    const texts = describedBy
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent ?? "");
    expect(texts).toContain(errorText("phone.invalid"));
  });

  it("банди хулоса фокусро ба ҳамон майдон мебарад", () => {
    mockFetch();
    renderForm();
    submit();
    const summary = screen.getByTestId("inquiry-error-summary");
    fireEvent.click(within(summary).getByText(errorText("consent.required")));
    expect(document.activeElement).toBe(screen.getByLabelText(tg(INQ.consent)));
  });

  it("то аввалин фиристодан хато нишон намедиҳад", () => {
    renderForm();
    expect(screen.queryByTestId("inquiry-error-summary")).toBeNull();
  });

  it("бе ризоият дархост НАМЕРАВАД", () => {
    const fetchMock = mockFetch();
    renderForm();
    fireEvent.change(screen.getByLabelText(new RegExp(tg(INQ.name))), {
      target: { value: "Аҳмад" },
    });
    fireEvent.change(screen.getByLabelText(new RegExp(tg(INQ.phone))), {
      target: { value: "+992 44 600 61 61" },
    });
    submit();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("inquiry-error-summary")).toHaveTextContent(
      errorText("consent.required")
    );
  });
});

describe("фиристодан", () => {
  it("баданаи дурустро мефиристад", async () => {
    const fetchMock = mockFetch();
    renderForm();
    fillValidForm();
    submit();
    await screen.findByTestId("inquiry-success");
    const body = bodyOf(fetchMock);
    expect(body.full_name).toBe("Аҳмад Раҳимов");
    expect(body.consent).toBe(true);
    expect(body.company_website).toBe("");
    expect(body.idempotency_key).toMatch(/^[A-Za-z0-9._:-]{8,64}$/);
  });

  it("клики ДУКАРАТА як дархост медиҳад", async () => {
    const fetchMock = mockFetch({ delayMs: 20 });
    renderForm();
    fillValidForm();
    submit();
    submit();
    submit();
    await screen.findByTestId("inquiry-success");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("тугмаро ҳангоми фиристодан ғайрифаъол мекунад", async () => {
    mockFetch({ delayMs: 20 });
    renderForm();
    fillValidForm();
    submit();
    expect(screen.getByRole("button", { name: tg(INQ.submitting) })).toBeDisabled();
    await screen.findByTestId("inquiry-success");
  });

  it("пас аз хато калиди идемпотентӣ ҲАМОН мемонад", async () => {
    const fetchMock = mockFetch({ status: 500, body: { error: { code: "internal_error" } } });
    renderForm();
    fillValidForm();
    submit();
    await screen.findByTestId("inquiry-server-error");
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetchMock, 0).idempotency_key).toBe(bodyOf(fetchMock, 1).idempotency_key);
  });
});

describe("ҳолати хато", () => {
  it("матни локализатсияшуда нишон медиҳад ва форма боқӣ мемонад", async () => {
    mockFetch({ status: 429, body: { error: { code: "rate_limited" } } });
    renderForm();
    fillValidForm();
    submit();
    const box = await screen.findByTestId("inquiry-server-error");
    expect(box).toHaveTextContent(tg("public.inquiry.error.server.rateLimited"));
    expect(screen.getByTestId("inquiry-form")).toBeInTheDocument();
  });

  it("хатои шабакаро ҳамчун матн нишон медиҳад", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderForm();
    fillValidForm();
    submit();
    const box = await screen.findByTestId("inquiry-server-error");
    expect(box).toHaveTextContent(tg("public.inquiry.error.server.network"));
  });
});

describe("ҳолати муваффақият", () => {
  it("рақами истинод, паём ва қадамҳоро нишон медиҳад", async () => {
    mockFetch();
    renderForm();
    fillValidForm();
    submit();
    const success = await screen.findByTestId("inquiry-success");
    expect(screen.getByTestId("inquiry-reference")).toHaveTextContent("INQ-2026-000007");
    expect(success).toHaveTextContent(tg("public.inquiry.success.message"));
    expect(success).toHaveTextContent(tg("public.inquiry.success.step.review"));
    expect(success).toHaveTextContent(tg("public.inquiry.success.step.keepReference"));
    // Форма дигар нест — такрори тасодуфӣ имконнопазир аст.
    expect(screen.queryByTestId("inquiry-form")).toBeNull();
  });

  it("фокусро ба блоки натиҷа мебарад", async () => {
    mockFetch();
    renderForm();
    fillValidForm();
    submit();
    const success = await screen.findByTestId("inquiry-success");
    await waitFor(() => expect(document.activeElement).toBe(success));
  });

  it("`reference: null` рақами СОХТА нишон намедиҳад", async () => {
    mockFetch({ status: 202, body: { ...SUCCESS, reference: null } });
    renderForm();
    fillValidForm();
    submit();
    const success = await screen.findByTestId("inquiry-success");
    expect(screen.queryByTestId("inquiry-reference")).toBeNull();
    // Вале паёми умумӣ ҳамоно нишон дода мешавад — фиристанда фарқро намебинад.
    expect(success).toHaveTextContent(tg("public.inquiry.success.message"));
  });

  it("«муроҷиати нав» формаро тоза мекунад ва калиди НАВ мегирад", async () => {
    const fetchMock = mockFetch();
    renderForm();
    fillValidForm();
    submit();
    await screen.findByTestId("inquiry-success");

    fireEvent.click(screen.getByRole("button", { name: tg(INQ.successAgain) }));
    const name = screen.getByLabelText(new RegExp(tg(INQ.name))) as HTMLInputElement;
    expect(name.value).toBe("");

    fillValidForm();
    submit();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(bodyOf(fetchMock, 0).idempotency_key).not.toBe(bodyOf(fetchMock, 1).idempotency_key);
  });

  it("`onSubmitted` натиҷаро ба саҳифа медиҳад", async () => {
    mockFetch();
    const onSubmitted = vi.fn();
    renderForm("inquiry", { onSubmitted });
    fillValidForm();
    submit();
    await screen.findByTestId("inquiry-success");
    expect(onSubmitted).toHaveBeenCalledWith(expect.objectContaining({ reference: SUCCESS.reference }));
  });
});

describe("дархости банд", () => {
  it("огоҳии «ин ҳанӯз банд нест»-ро нишон медиҳад", () => {
    renderForm("reservation");
    expect(screen.getByTestId("inquiry-form")).toHaveTextContent(tg(INQ.reservationNotice));
  });

  it("майдонҳои худро дорад ва мавзӯъро НАМЕПУРСАД", () => {
    renderForm("reservation");
    expect(screen.getByLabelText(new RegExp(tg(INQ.financing)))).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(tg(INQ.contactTime)))).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(tg(INQ.topic)))).toBeNull();
  });

  it("бе квартира дархостро намефиристад", () => {
    const fetchMock = mockFetch();
    renderForm("reservation", { apartment: undefined });
    fillValidForm();
    submit();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("inquiry-error-summary")).toHaveTextContent(
      errorText("apartment.required")
    );
  });

  it("квартираро ба backend мефиристад", async () => {
    const fetchMock = mockFetch({ body: { ...SUCCESS, reference: "REQ-2026-000001" } });
    renderForm("reservation");
    fillValidForm();
    submit();
    await screen.findByTestId("inquiry-success");
    expect(bodyOf(fetchMock).apartment).toBe("a-101");
    expect(screen.getByTestId("inquiry-reference")).toHaveTextContent("REQ-2026-000001");
  });
});
