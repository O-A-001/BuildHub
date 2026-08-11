// Дархостҳо ва мукотиба дар кабинети харидор (Phase 9.7).
//
// Даъвоҳои муҳим:
//   * ҳолати `waiting_customer` ҳамчун «дар интизори ҷавоби шумо» навишта
//     мешавад, на ҳамчун код ва на бо забони CRM (§96);
//   * маҳдудияти §56 (429) ҷумлаи ХУДРО мегирад, на «хатои номаълум» —
//     вагарна харидор формаро такрор ба такрор пур мекард;
//   * паёми ХАРИДОР ва паёми КОРМАНД аз ҳам фарқ мекунанд, вале НОМИ корманд
//     ҳеҷ гоҳ намебарояд;
//   * HTML-и хом ИҶРО НАМЕШАВАД: матн ҳамчун матн render мешавад.

import React from "react";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import { translate } from "@buildhub/i18n";
import RequestDetailPage from "../../(portal)/requests/[requestId]/page";
import NewRequestPage from "../../(portal)/requests/new/page";
import RequestsPage from "../../(portal)/requests/page";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";
import { apiError, installFetch } from "./_harness/portalFetch";
import {
  FAKE_REQUEST_ID,
  fakeMe,
  fakeRequestDetail,
  fakeRequestListItem,
  fakeRequestMessage,
  page,
  renderPortal,
} from "./_harness/render";

const t = (key: string): string => translate("tg", key);

const SESSION = {
  "/portal/auth/refresh/": { status: 200, body: { access: "access-token" } },
  "/portal/me/": { status: 200, body: fakeMe() },
};

const LIST_PATH = "/portal/requests/";
const DETAIL_PATH = `/portal/requests/${FAKE_REQUEST_ID}/`;
const MESSAGES_PATH = `/portal/requests/${FAKE_REQUEST_ID}/messages/`;
const READ_PATH = `/portal/requests/${FAKE_REQUEST_ID}/read/`;
const CANCEL_PATH = `/portal/requests/${FAKE_REQUEST_ID}/cancel/`;
const PROPERTIES_PATH = "/portal/properties/";

/** Ҳолатҳои ХОМ, ки ҳеҷ гоҳ ба экран намебароянд. */
const RAW_STATUSES = ["waiting_customer", "in_progress", "payment_question", "normal"];

describe("requests list", () => {
  beforeEach(() => {
    resetNavigation("/requests");
  });

  it("writes «waiting for your reply» instead of the raw status", async () => {
    installFetch({
      ...SESSION,
      [LIST_PATH]: { status: 200, body: page([fakeRequestListItem()]) },
    });
    renderPortal(<RequestsPage />);

    expect(
      await screen.findByText(t("customerPortal.requests.status.waiting_customer"))
    ).toBeInTheDocument();
    // Навъ ва муҳиммӣ низ ҷумлаанд.
    expect(
      screen.getByText(t("customerPortal.requests.type.payment_question"))
    ).toBeInTheDocument();
    expect(screen.getByText(t("customerPortal.requests.priority.normal"))).toBeInTheDocument();

    const text = document.body.textContent ?? "";
    for (const raw of RAW_STATUSES) {
      expect(text, raw).not.toContain(raw);
    }
    expect(text).not.toContain("customerPortal.");
  });

  it("marks the unread reply with words, not only with colour", async () => {
    installFetch({
      ...SESSION,
      [LIST_PATH]: { status: 200, body: page([fakeRequestListItem({ unread_count: 2 })]) },
    });
    renderPortal(<RequestsPage />);

    expect(
      await screen.findByText(`${t("customerPortal.requests.unread")}: 2`)
    ).toBeInTheDocument();
  });

  it("shows no unread marker when everything is read", async () => {
    installFetch({
      ...SESSION,
      [LIST_PATH]: { status: 200, body: page([fakeRequestListItem({ unread_count: 0 })]) },
    });
    renderPortal(<RequestsPage />);

    await screen.findByText(t("customerPortal.requests.status.waiting_customer"));
    expect(
      screen.queryByText(new RegExp(t("customerPortal.requests.unread")))
    ).not.toBeInTheDocument();
  });

  it("explains an empty list and still offers the new-request link", async () => {
    installFetch({ ...SESSION, [LIST_PATH]: { status: 200, body: page([]) } });
    renderPortal(<RequestsPage />);

    expect(await screen.findByText(t("customerPortal.requests.empty"))).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: t("customerPortal.requests.new") })
    ).toHaveAttribute("href", "/requests/new");
  });
});

describe("new request form", () => {
  beforeEach(() => {
    resetNavigation("/requests/new");
  });

  it("turns the daily limit (429) into an actionable sentence", async () => {
    installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([]) },
      [LIST_PATH]: apiError(429, "customer_request_rate_limited"),
    });
    renderPortal(<NewRequestPage />);

    const subject = await screen.findByLabelText(t("customerPortal.requests.form.subject"));
    await userEvent.type(subject, "Саволи ман");
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.requests.form.submit") })
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(t("customerPortal.requests.form.error.rateLimited"));
    // На коди хом ва на паёми умумии «хатои номаълум».
    expect(document.body.textContent).not.toContain("customer_request_rate_limited");
    expect(alert).not.toHaveTextContent(t("customerPortal.errors.unknown"));
  });

  it("asks for a subject before sending anything to the server", async () => {
    const installed = installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<NewRequestPage />);

    await screen.findByLabelText(t("customerPortal.requests.form.subject"));
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.requests.form.submit") })
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      t("customerPortal.requests.form.error.required")
    );
    expect(
      installed.calls.some((call) => call.method === "POST" && call.url.endsWith(LIST_PATH))
    ).toBe(false);
  });

  it("offers every request type as a sentence, never as a code", async () => {
    installFetch({
      ...SESSION,
      [PROPERTIES_PATH]: { status: 200, body: page([]) },
    });
    renderPortal(<NewRequestPage />);

    const select = await screen.findByLabelText(t("customerPortal.requests.form.type"));
    expect(select).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: t("customerPortal.requests.type.defect_warranty") })
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("defect_warranty");
  });
});

describe("request conversation", () => {
  beforeEach(() => {
    resetNavigation(`/requests/${FAKE_REQUEST_ID}`);
    setTestParams({ requestId: FAKE_REQUEST_ID });
  });

  const CONVERSATION = {
    ...SESSION,
    [MESSAGES_PATH]: {
      status: 200,
      body: page([
        fakeRequestMessage({ author_kind: "customer", body: "Саволи ман" }),
        fakeRequestMessage({
          id: "77777777-aaaa-2222-3333-444444444444",
          author_kind: "staff",
          body: "Ҷавоби ширкат",
        }),
      ]),
    },
    [READ_PATH]: { status: 200, body: fakeRequestDetail({ unread_count: 0 }) },
    [DETAIL_PATH]: { status: 200, body: fakeRequestDetail() },
  };

  it("separates my message from the company's without naming any employee", async () => {
    installFetch(CONVERSATION);
    renderPortal(<RequestDetailPage />);

    expect(await screen.findByText("Саволи ман")).toBeInTheDocument();
    expect(screen.getByText("Ҷавоби ширкат")).toBeInTheDocument();

    // Ду тарафи ОШКОР: «Шумо» ва «Ширкат».
    expect(
      screen.getByText(new RegExp(`^${t("customerPortal.requests.messages.you")} —`))
    ).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`^${t("customerPortal.requests.messages.company")} —`))
    ).toBeInTheDocument();

    // Ва ду класси ГУНОГУН — ранг такрори маънист, на ягона нишона.
    const mine = document.querySelectorAll(".msg--mine");
    const theirs = document.querySelectorAll(".msg--theirs");
    expect(mine).toHaveLength(1);
    expect(theirs).toHaveLength(1);

    const text = document.body.textContent ?? "";
    for (const raw of ["customer", "staff", "author_kind"]) {
      expect(text, raw).not.toContain(raw);
    }
  });

  it("renders raw HTML as text and never executes it", async () => {
    installFetch({
      ...CONVERSATION,
      [MESSAGES_PATH]: {
        status: 200,
        body: page([
          fakeRequestMessage({
            body: '<img src=x onerror="document.title=\'xss\'"><b>ғафс</b>',
          }),
        ]),
      },
    });
    renderPortal(<RequestDetailPage />);

    // Матн АЙНАН ҳамон тавре меояд, ки сервер дод…
    expect(
      await screen.findByText('<img src=x onerror="document.title=\'xss\'"><b>ғафс</b>')
    ).toBeInTheDocument();
    // …ва ҳеҷ элементи воқеӣ сохта намешавад.
    expect(document.querySelector("img[src='x']")).toBeNull();
    expect(document.querySelector("b")).toBeNull();
    expect(document.title).not.toBe("xss");
  });

  it("marks the conversation read so the list badge disappears", async () => {
    const installed = installFetch(CONVERSATION);
    renderPortal(<RequestDetailPage />);

    await screen.findByText("Саволи ман");
    expect(
      installed.calls.some((call) => call.method === "POST" && call.url.endsWith(READ_PATH))
    ).toBe(true);
  });

  it("offers cancelling only while the request is still open", async () => {
    installFetch({
      ...CONVERSATION,
      [DETAIL_PATH]: { status: 200, body: fakeRequestDetail({ status: "in_progress" }) },
      [READ_PATH]: { status: 200, body: fakeRequestDetail({ status: "in_progress" }) },
    });
    renderPortal(<RequestDetailPage />);

    expect(
      await screen.findByText(t("customerPortal.requests.cancel.unavailable"))
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.requests.cancel.submit") })
    ).not.toBeInTheDocument();
  });

  it("retries the cancel once with the version the server reported", async () => {
    const seen: unknown[] = [];
    const installed = installFetch({
      ...CONVERSATION,
      [DETAIL_PATH]: { status: 200, body: fakeRequestDetail({ status: "open" }) },
      [READ_PATH]: { status: 200, body: fakeRequestDetail({ status: "open" }) },
      [CANCEL_PATH]: (body) => {
        seen.push(body);
        const version = (body as { expected_version?: number }).expected_version;
        // Сервер версияи ҲАҚИҚИРО дар `details` бармегардонад — маҳз ҳамин
        // роҳи ягонаи мизоҷ аст, зеро `row_version` дар сарҳади муштарӣ нест.
        if (version !== 7) {
          return {
            status: 409,
            body: {
              error: {
                code: "stale_version",
                message: "stale",
                details: { current_version: 7 },
                request_id: "test-request-id",
              },
            },
          };
        }
        return { status: 200, body: fakeRequestDetail({ status: "cancelled" }) };
      },
    });
    renderPortal(<RequestDetailPage />);

    const reason = await screen.findByLabelText(t("customerPortal.requests.cancel.reason"));
    await userEvent.type(reason, "дигар лозим нест");
    await userEvent.click(
      screen.getByRole("button", { name: t("customerPortal.requests.cancel.submit") })
    );

    expect(
      await screen.findByText(t("customerPortal.requests.status.cancelled"))
    ).toBeInTheDocument();
    // ДУ кӯшиш, на ҳалқа.
    const cancels = installed.calls.filter((call) => call.url.endsWith(CANCEL_PATH));
    expect(cancels).toHaveLength(2);
    expect(seen).toEqual([
      { reason: "дигар лозим нест", expected_version: 1 },
      { reason: "дигар лозим нест", expected_version: 7 },
    ]);
  });

  it("closes the reply box for a closed request", async () => {
    installFetch({
      ...CONVERSATION,
      [DETAIL_PATH]: { status: 200, body: fakeRequestDetail({ status: "closed" }) },
      [READ_PATH]: { status: 200, body: fakeRequestDetail({ status: "closed" }) },
    });
    renderPortal(<RequestDetailPage />);

    expect(await screen.findByText(t("customerPortal.requests.closed"))).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: t("customerPortal.requests.messages.send") })
    ).not.toBeInTheDocument();
  });
});
