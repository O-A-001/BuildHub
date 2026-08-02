// Формаи муроҷиат — ҷои ЯГОНАи кафолати ҳимоя ва дастрасии форма.
//
// Чиро маҳз ин файл мебандад:
//
// 1. **Роҳи ЯГОНА.** Форма ба `/api/public/v1/inquiries/`-и Phase 4.9 меравад
//    ва ҳеҷ endpoint-и дигар намезанад.
// 2. **Идемпотентӣ.** Такрори «Submit» пас аз хатои шабака ҲАМОН
//    `idempotency_key`-ро мефиристад — вагарна як муштарӣ ду lead месохт.
// 3. **Honeypot.** Майдони дом ҳамеша фиристода мешавад ва ҳамеша холист;
//    он аз клавиатура ва аз хонандаи экран пинҳон аст.
// 4. **Ризоият.** Бе `consent` тугма фаъол намешавад ва ҳеҷ дархост намеравад.
// 5. **Хато ҳеҷ гоҳ матни backend-ро нишон намедиҳад** — танҳо матни
//    локализатсияшуда аз рӯи коди хато.

import axe from "axe-core";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ContactForm } from "../ContactForm";
import { CONTACT, resolveTranslate } from "../messages";

const t = resolveTranslate("tg");

interface FetchCall {
  url: string;
  body: Record<string, unknown>;
}

const calls: FetchCall[] = [];

/**
 * Дархости № `index` — бо санҷиши ошкоро.
 *
 * `calls[i]` дар `noUncheckedIndexedAccess` навъи `| undefined` дорад, ва
 * `!`-и хомӯшона хатои воқеиро («дархост умуман нарафт») ба `TypeError`-и
 * номафҳум табдил медод. Ин ёвар сабабро возеҳ мегӯяд.
 */
function call(index: number): FetchCall {
  const found = calls[index];
  if (!found) throw new Error(`дархости №${index} рух надод (ҳамагӣ ${calls.length})`);
  return found;
}

function jsonResponse(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: "",
    json: async () => body,
  } as unknown as Response;
}

function mockFetch(handler: (call: FetchCall) => Response | Promise<Response>) {
  const spy = vi.fn(async (url: string, init?: RequestInit) => {
    const call: FetchCall = {
      url: String(url),
      body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>,
    };
    calls.push(call);
    return handler(call);
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

const SUCCESS = {
  reference: "INQ-2026-000001",
  status: "received",
  message_key: "public.inquiry.success.message",
  next_steps: ["public.inquiry.success.step.review"],
};

function mount(props: Record<string, unknown> = {}) {
  return render(
    <ContactForm locale="tg" sourcePage="/tg/contact" {...props} />,
  );
}

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(new RegExp(t(CONTACT.fieldName))), "Аҳмад Раҳимов");
  await user.type(screen.getByLabelText(new RegExp(t(CONTACT.fieldPhone))), "+992 44 600 61 61");
  await user.click(screen.getByRole("checkbox", { name: new RegExp(t(CONTACT.consentLabel)) }));
}

beforeEach(() => {
  calls.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ContactForm — the single submission path", () => {
  it("posts to the shared Phase 4.9 inquiries endpoint", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(call(0).url).toContain("/api/public/v1/inquiries/");
  });

  it("sends the contact page as the CRM source", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(call(0).body.source_page).toBe("/tg/contact");
    expect(call(0).body.preferred_language).toBe("tg");
    expect(call(0).body.topic).toBe("general");
  });

  it("always sends an empty honeypot field", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(call(0).body.company_website).toBe("");
  });

  it("never caches the submission response", async () => {
    const user = userEvent.setup();
    const spy = mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(spy.mock.calls[0]?.[1]).toMatchObject({ cache: "no-store" });
  });
});

describe("idempotency", () => {
  it("reuses the same key when the first attempt failed", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    mockFetch(() => {
      attempt += 1;
      return attempt === 1
        ? jsonResponse(500, { error: { code: "internal_error" } })
        : jsonResponse(201, SUCCESS);
    });
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));
    await waitFor(() => expect(calls).toHaveLength(1));
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));
    await waitFor(() => expect(calls).toHaveLength(2));

    expect(call(1).body.idempotency_key).toBe(call(0).body.idempotency_key);
  });

  it("sends a non-empty key on the very first attempt", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(String(call(0).body.idempotency_key).length).toBeGreaterThan(8);
  });
});

describe("consent gate", () => {
  it("keeps the submit button disabled without consent", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await user.type(screen.getByLabelText(new RegExp(t(CONTACT.fieldName))), "Аҳмад");
    await user.type(screen.getByLabelText(new RegExp(t(CONTACT.fieldPhone))), "+992900000000");

    expect(screen.getByRole("button", { name: t(CONTACT.submit) })).toBeDisabled();
    expect(calls).toHaveLength(0);
  });

  it("explains why the button is disabled", () => {
    mount();
    expect(screen.getByText(t(CONTACT.consentRequired))).toBeInTheDocument();
  });

  it("keeps the button disabled while the name is empty", async () => {
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("checkbox", { name: new RegExp(t(CONTACT.consentLabel)) }));
    expect(screen.getByRole("button", { name: t(CONTACT.submit) })).toBeDisabled();
  });
});

describe("outcome states", () => {
  it("shows the reference number after a successful submission", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    expect(await screen.findByText(t(CONTACT.successTitle))).toBeInTheDocument();
    expect(screen.getByText("INQ-2026-000001")).toBeInTheDocument();
  });

  it("translates a rate-limit error instead of showing the backend message", async () => {
    const user = userEvent.setup();
    mockFetch(() =>
      jsonResponse(429, { error: { code: "rate_limited", message: "Аз ҳад зиёд дархост." } }),
    );
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t(CONTACT.formErrorRateLimited));
  });

  it("reports a disabled form as unavailable, not as a network failure", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(404, { error: { code: "not_found" } }));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    expect(await screen.findByRole("alert")).toHaveTextContent(t(CONTACT.formErrorUnavailable));
  });

  it("lets the visitor start a new enquiry after success", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));
    await screen.findByText(t(CONTACT.successTitle));
    await user.click(screen.getByRole("button", { name: t(CONTACT.successAgain) }));

    expect(screen.getByRole("button", { name: t(CONTACT.submit) })).toBeInTheDocument();
  });
});

describe("accessibility", () => {
  it("has no axe violation", async () => {
    const { container } = mount();
    const results = await axe.run(container);
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("labels the form itself", () => {
    mount();
    expect(screen.getByRole("form", { name: t(CONTACT.a11yForm) })).toBeInTheDocument();
  });

  it("hides the honeypot from keyboard and screen readers", () => {
    const { container } = mount();
    const honeypot = container.querySelector<HTMLInputElement>('input[name="company_website"]');
    expect(honeypot).not.toBeNull();
    expect(honeypot?.tabIndex).toBe(-1);
    expect(honeypot?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("moves focus to the success message so it is announced", async () => {
    const user = userEvent.setup();
    mockFetch(() => jsonResponse(201, SUCCESS));
    mount();

    await fillRequired(user);
    await user.click(screen.getByRole("button", { name: t(CONTACT.submit) }));

    const success = await screen.findByTestId("contact-success");
    await waitFor(() => expect(success).toHaveFocus());
  });
});
