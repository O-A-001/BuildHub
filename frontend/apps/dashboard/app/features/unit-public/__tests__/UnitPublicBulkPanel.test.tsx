// Тестҳои панели амали оммавии каталог (Phase 4.5).

import React from "react";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, UNIT_PUBLIC_BULK_MAX } from "@buildhub/api-client";
import type { UnitPublicBulkResult } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  callArgs,
  makeAuthState,
} from "../../../components/__tests__/_harness/stubs";
import { UnitPublicBulkPanel } from "../UnitPublicBulkPanel";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

const ALL_PERMISSIONS = [
  "units.public_view_config",
  "units.public_bulk_manage",
  "units.public_publish",
];

function makeResult(
  overrides: Partial<UnitPublicBulkResult> = {},
): UnitPublicBulkResult {
  return {
    action: "set_visibility",
    mode: "commit",
    requested: 2,
    matched: 2,
    changed: 2,
    errors: [],
    ...overrides,
  };
}

function setAuth(
  bulk = vi.fn().mockResolvedValue(makeResult()),
  permissions: readonly string[] = ALL_PERMISSIONS,
) {
  auth.state = makeAuthState({
    client: { unitPublic: { bulk } } as never,
    permissions,
  });
  return bulk;
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("UnitPublicBulkPanel — намоиш ва иҷозатҳо", () => {
  it("бе интихоб ҳеҷ чиз render намекунад", () => {
    setAuth();
    const { container } = renderWithLocale(
      <UnitPublicBulkPanel unitIds={[]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("бе units.public_bulk_manage ҳеҷ чиз render намекунад", () => {
    setAuth(vi.fn(), ["units.public_view_config"]);
    const { container } = renderWithLocale(
      <UnitPublicBulkPanel unitIds={["u-1"]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("бе units.public_view_config ҳеҷ чиз render намекунад", () => {
    setAuth(vi.fn(), ["units.public_bulk_manage"]);
    const { container } = renderWithLocale(
      <UnitPublicBulkPanel unitIds={["u-1"]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("шумораи интихобшударо нишон медиҳад", () => {
    setAuth();
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1", "u-2"]} />);
    expect(screen.getByText("Интихобшуда: 2")).toBeInTheDocument();
  });

  it("бе units.public_publish амалҳои нашрро пешниҳод намекунад", () => {
    setAuth(vi.fn(), ["units.public_view_config", "units.public_bulk_manage"]);
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    const select = screen.getByRole("combobox", { name: "Амал" });
    expect(
      screen.queryByRole("option", { name: "Нашр кардан" }),
    ).not.toBeInTheDocument();
    expect(select).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Танзими намоиш" }),
    ).toBeInTheDocument();
  });

  it("бо units.public_publish амалҳои нашр дастрасанд", () => {
    setAuth();
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    expect(
      screen.getByRole("option", { name: "Нашр кардан" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Аз нашр гирифтан" }),
    ).toBeInTheDocument();
  });

  it("аз ҳадди 500 объект зиёд бошад, амалро мебандад", () => {
    setAuth();
    const ids = Array.from(
      { length: UNIT_PUBLIC_BULK_MAX + 1 },
      (_unused, index) => `u-${index}`,
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={ids} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Аз 500 объект зиёд интихоб шуд",
    );
    expect(screen.getByRole("button", { name: "Иҷро кардан" })).toBeDisabled();
  });
});

describe("UnitPublicBulkPanel — иҷрои амал", () => {
  it("бе интихоби ягон парчам set_visibility-ро намефиристад", () => {
    setAuth();
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    expect(
      screen.getByRole("button", { name: "Пешнамоиши шумора" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Иҷро кардан" })).toBeDisabled();
  });

  it("пешнамоиш mode=preview мефиристад ва ҳеҷ чиз наменависад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth(
      vi
        .fn()
        .mockResolvedValue(
          makeResult({ mode: "preview", changed: 0, matched: 2 }),
        ),
    );
    const onCompleted = vi.fn();
    renderWithLocale(
      <UnitPublicBulkPanel
        unitIds={["u-1", "u-2"]}
        onCompleted={onCompleted}
      />,
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Нарх" }),
      "off",
    );
    await user.click(screen.getByRole("button", { name: "Пешнамоиши шумора" }));

    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(bulk).toHaveBeenCalledWith({
      action: "set_visibility",
      unit_ids: ["u-1", "u-2"],
      mode: "preview",
      values: { show_price: false },
    });
    expect(
      await screen.findByText("Пешнамоиш — ҳеҷ чиз навишта нашуд."),
    ).toBeInTheDocument();
    expect(onCompleted).not.toHaveBeenCalled();
  });

  it("иҷро mode=commit мефиристад ва рӯйхатро навсозӣ мекунад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth();
    const onCompleted = vi.fn();
    renderWithLocale(
      <UnitPublicBulkPanel
        unitIds={["u-1", "u-2"]}
        onCompleted={onCompleted}
      />,
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Масоҳат" }),
      "on",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));

    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(callArgs(bulk)[0]).toMatchObject({
      mode: "commit",
      values: { show_area: true },
    });
    expect(onCompleted).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText("Амали оммавӣ иҷро шуд."),
    ).toBeInTheDocument();
  });

  it("якчанд парчамро якҷоя мефиристад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth();
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Ошёна" }),
      "off",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Бино" }),
      "on",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(callArgs(bulk)[0]).toMatchObject({
      values: { show_floor: false, show_building: true },
    });
  });

  it("set_features танҳо show_features мефиристад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth(
      vi.fn().mockResolvedValue(makeResult({ action: "set_features" })),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "set_features",
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Намоиши хусусиятҳо" }),
      "off",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(bulk).toHaveBeenCalledWith({
      action: "set_features",
      unit_ids: ["u-1"],
      mode: "commit",
      values: { show_features: false },
    });
  });

  it("clear_featured бе values мефиристад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth(
      vi.fn().mockResolvedValue(makeResult({ action: "clear_featured" })),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "clear_featured",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    await waitFor(() => expect(bulk).toHaveBeenCalledTimes(1));
    expect(bulk).toHaveBeenCalledWith({
      action: "clear_featured",
      unit_ids: ["u-1"],
      mode: "commit",
      values: undefined,
    });
  });

  it("нашри оммавӣ амали publish-ро мефиристад", async () => {
    const user = userEvent.setup();
    const bulk = setAuth(
      vi.fn().mockResolvedValue(makeResult({ action: "publish" })),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1", "u-2"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "publish",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    await waitFor(() =>
      expect(bulk).toHaveBeenCalledWith({
        action: "publish",
        unit_ids: ["u-1", "u-2"],
        mode: "commit",
        values: undefined,
      }),
    );
  });

  it("шумораҳои натиҷаро нишон медиҳад", async () => {
    const user = userEvent.setup();
    setAuth(
      vi.fn().mockResolvedValue(
        makeResult({
          action: "clear_featured",
          requested: 5,
          matched: 4,
          changed: 3,
        }),
      ),
    );
    renderWithLocale(
      <UnitPublicBulkPanel unitIds={["u-1", "u-2", "u-3", "u-4", "u-5"]} />,
    );
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "clear_featured",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Фиристодашуда: 5");
    expect(status).toHaveTextContent("Ёфтшуда: 4");
    expect(status).toHaveTextContent("Тағйирёфта: 3");
    expect(status).toHaveTextContent("Ҳеҷ сатр хато надод.");
  });

  it("хатоҳои сатриро бо монеаҳои маҳаллисозишуда нишон медиҳад", async () => {
    const user = userEvent.setup();
    setAuth(
      vi.fn().mockResolvedValue(
        makeResult({
          action: "publish",
          requested: 2,
          matched: 2,
          changed: 1,
          errors: [
            {
              unit: "u-2",
              code: "validation_error",
              message: "Unit cannot be published.",
              missing: ["price_missing"],
            },
          ],
        }),
      ),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1", "u-2"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "publish",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    const row = await screen.findByText(/u-2:/);
    expect(row).toHaveTextContent("Маълумот нодуруст аст.");
    expect(row).toHaveTextContent(
      "Нарх гузошта нашудааст, вале намоиши нарх фаъол аст.",
    );
  });

  it("хатои API-ро маҳаллисозишуда нишон медиҳад", async () => {
    const user = userEvent.setup();
    setAuth(
      vi.fn().mockRejectedValue(
        new ApiClientError(403, {
          code: "permission_denied",
          message: "denied",
          details: null,
          request_id: "req-9",
        }),
      ),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "clear_featured",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Иҷозат дода нашуд.",
    );
  });

  it("иваз кардани амал натиҷаи кӯҳнаро тоза мекунад", async () => {
    const user = userEvent.setup();
    setAuth(
      vi.fn().mockResolvedValue(makeResult({ action: "clear_featured" })),
    );
    renderWithLocale(<UnitPublicBulkPanel unitIds={["u-1"]} />);
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "clear_featured",
    );
    await user.click(screen.getByRole("button", { name: "Иҷро кардан" }));
    await screen.findByRole("status");
    await user.selectOptions(
      screen.getByRole("combobox", { name: "Амал" }),
      "set_features",
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
