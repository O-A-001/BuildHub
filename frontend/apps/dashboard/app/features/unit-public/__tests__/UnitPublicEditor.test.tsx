// Тестҳои муҳаррири профили оммавии объект (Phase 4.5).
//
// Ҳеҷ тест ба шабака намеравад: `useAuth` mock мешавад ва `client` танҳо
// методҳои интизоршавандаро дорад — агар компонент методи дигарро даъват
// кунад, тест бо хатои возеҳ меафтад.

import React from "react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "@buildhub/api-client";
import type { UnitPublicProfileDto } from "@buildhub/api-client";
import type { AuthState } from "@buildhub/auth";
import type { UnitFeatureValue, UnitMedia } from "@buildhub/types";

import { renderWithLocale } from "../../../components/__tests__/_harness/render";
import {
  callArgs,
  makeAuthState,
  paginated,
} from "../../../components/__tests__/_harness/stubs";
import { UnitPublicEditor } from "../UnitPublicEditor";

const auth = vi.hoisted(() => ({ state: null as AuthState | null }));

vi.mock("@buildhub/auth", () => ({
  useAuth: (): AuthState => {
    if (!auth.state) throw new Error("auth stub is not configured");
    return auth.state;
  },
}));

vi.mock("@buildhub/api-client/src/files", () => ({
  createFilesApi: () => ({ uploadFile: vi.fn() }),
}));

const ALL_PERMISSIONS = [
  "units.public_view_config",
  "units.public_manage",
  "units.public_media_manage",
  "units.public_preview",
  "units.public_publish",
  "file.upload",
];

function makeProfile(
  overrides: Partial<UnitPublicProfileDto> = {},
): UnitPublicProfileDto {
  return {
    id: "profile-1",
    unit: "unit-1",
    building: "building-1",
    project: "project-1",
    floor: "floor-1",
    public_id: "public-unit-1",
    public_slug: "a-101",
    publication_status: "draft",
    is_public: false,
    is_featured: false,
    display_order: 0,
    public_title: "Хонаи A-101",
    cover_image: null,
    floor_plan_image: null,
    published_at: null,
    published_by: null,
    row_version: 5,
    public_status: "available",
    show_unit_number: true,
    show_price: true,
    show_price_per_m2: true,
    show_status: true,
    show_area: true,
    show_floor: true,
    show_project: true,
    show_building: true,
    show_features: true,
    translations: [
      { locale: "tg", public_title: "Хонаи A-101", short_description: "Кӯтоҳ" },
    ],
    ...overrides,
  };
}

function makeMedia(): UnitMedia {
  return {
    id: "media-1",
    file: "file-1",
    title: "",
    original_filename: "cover.png",
    content_type: "image/png",
    size: 2048,
    uploaded_by: null,
    created_at: "2026-01-01T00:00:00Z",
    unit: "unit-1",
    kind: "photo",
    caption: "Муқоваи хона",
    is_cover: false,
    sort_order: 0,
    url: null,
  };
}

function makeFeature(): UnitFeatureValue {
  return {
    id: "fv-1",
    unit: "unit-1",
    feature: "f-1",
    feature_code: "balcony",
    feature_name: "Балкон",
    value_type: "boolean",
    value: true,
    value_boolean: true,
    value_text: "",
    value_integer: null,
    value_decimal: null,
    value_choice: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

interface StubOptions {
  profile?: UnitPublicProfileDto;
  unitPublic?: Record<string, unknown>;
  permissions?: readonly string[];
  media?: UnitMedia[];
  features?: UnitFeatureValue[];
}

function setAuth(options: StubOptions = {}) {
  const {
    profile = makeProfile(),
    unitPublic = {},
    permissions = ALL_PERMISSIONS,
    media,
    features,
  } = options;
  const api = {
    get: vi.fn().mockResolvedValue(profile),
    update: vi.fn(),
    publish: vi.fn(),
    unpublish: vi.fn(),
    preview: vi.fn(),
    bulk: vi.fn(),
    ...unitPublic,
  };
  const client: Record<string, unknown> = { unitPublic: api };
  if (media) client.unitMedia = vi.fn().mockResolvedValue(paginated(media));
  if (features) client.unitFeatures = vi.fn().mockResolvedValue(features);
  auth.state = makeAuthState({ client: client as never, permissions });
  return api;
}

function conflict(): ApiClientError {
  return new ApiClientError(409, {
    code: "conflict",
    message: "Stale unit public profile version.",
    details: { reason: "UNIT_STALE_VERSION" },
    request_id: "req-1",
  });
}

afterEach(() => {
  auth.state = null;
  vi.restoreAllMocks();
});

describe("UnitPublicEditor — дастрасӣ ва боркунӣ", () => {
  it("бе units.public_view_config саҳифаро намебандад ва дархост намефиристад", async () => {
    const api = setAuth({ permissions: ["units.public_manage"] });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(await screen.findByText("Дастрасӣ маҳдуд аст")).toBeInTheDocument();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("ҳолати нашр ва ҳолати оммавиро нишон медиҳад", async () => {
    setAuth({
      profile: makeProfile({
        publication_status: "published",
        is_public: true,
        public_status: "reserved",
      }),
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const status = await screen.findByText(/Ҳолати нашр: Дар каталог/);
    expect(status).toHaveTextContent("Ҳолати оммавӣ: Захира");
    expect(status).toHaveTextContent("Версия 5");
  });

  it("хатои боркуниро маҳаллисозишуда нишон медиҳад", async () => {
    setAuth({
      unitPublic: {
        get: vi.fn().mockRejectedValue(
          new ApiClientError(403, {
            code: "permission_denied",
            message: "denied",
            details: null,
            request_id: "req-2",
          }),
        ),
      },
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Иҷозат дода нашуд.",
    );
  });

  it("ҳамаи нӯҳ парчами намоишро render мекунад", async () => {
    setAuth();
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await screen.findByRole("checkbox", { name: "Рақами объект" });
    for (const label of [
      "Рақами объект",
      "Нарх",
      "Нарх барои 1 м²",
      "Ҳолат",
      "Масоҳат",
      "Ошёна",
      "Лоиҳа",
      "Бино",
      "Хусусиятҳо",
    ]) {
      expect(screen.getByRole("checkbox", { name: label })).toBeInTheDocument();
    }
  });

  it("парчами is_public танҳо барои хондан аст (checkbox надорад)", async () => {
    setAuth();
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await screen.findByRole("checkbox", { name: "Тавсияшуда" });
    expect(
      screen.queryByRole("checkbox", { name: "Дар каталоги оммавӣ" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Ин парчамро танҳо «Нашр кардан»/),
    ).toBeInTheDocument();
  });

  it("тарҷумаҳои нарасидаро то се локал пур мекунад", async () => {
    setAuth();
    const user = userEvent.setup();
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await screen.findByRole("textbox", { name: "Сарлавҳаи оммавӣ TJ" });
    await user.click(screen.getByRole("tab", { name: "RU" }));
    expect(
      screen.getByRole("textbox", { name: "Сарлавҳаи оммавӣ RU" }),
    ).toHaveValue("");
    await user.click(screen.getByRole("tab", { name: "EN" }));
    expect(
      screen.getByRole("textbox", { name: "Сарлавҳаи оммавӣ EN" }),
    ).toHaveValue("");
  });
});

describe("UnitPublicEditor — нигоҳдорӣ", () => {
  it("expected_version ва майдонҳои таҳриршавандаро мефиристад", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue(makeProfile({ row_version: 6 }));
    setAuth({ unitPublic: { update } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const order = await screen.findByRole("spinbutton", {
      name: "Тартиби намоиш",
    });
    await user.clear(order);
    await user.type(order, "7");
    await user.click(screen.getByRole("checkbox", { name: "Нарх" }));
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update).toHaveBeenCalledWith(
      "unit-1",
      expect.objectContaining({
        display_order: 7,
        show_price: false,
        show_unit_number: true,
        public_slug: "a-101",
      }),
      5,
    );
  });

  it("матни локалиро дар PATCH бо ҳар се локал мефиристад", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue(makeProfile({ row_version: 6 }));
    setAuth({ unitPublic: { update } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await user.click(await screen.findByRole("tab", { name: "RU" }));
    const title = screen.getByRole("textbox", { name: "Сарлавҳаи оммавӣ RU" });
    await user.type(title, "Квартира A-101");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    const body = callArgs(update)[1] as {
      translations: Array<{ locale: string; public_title: string }>;
    };
    expect(body.translations.map((row) => row.locale)).toEqual([
      "tg",
      "ru",
      "en",
    ]);
    expect(body.translations[1]?.public_title).toBe("Квартира A-101");
  });

  it("баъди нашр slug-ро дар PATCH намефиристад", async () => {
    const user = userEvent.setup();
    const update = vi
      .fn()
      .mockResolvedValue(
        makeProfile({ publication_status: "published", row_version: 9 }),
      );
    setAuth({
      profile: makeProfile({
        publication_status: "published",
        is_public: true,
        row_version: 8,
      }),
      unitPublic: { update },
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const title = await screen.findByRole("textbox", {
      name: "Сарлавҳаи оммавӣ",
    });
    await user.type(title, "!");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(callArgs(update)[1]).not.toHaveProperty("public_slug");
    expect(callArgs(update)[2]).toBe(8);
  });

  it("баъди нашр майдони slug ғайрифаъол мешавад", async () => {
    setAuth({
      profile: makeProfile({
        publication_status: "published",
        is_public: true,
      }),
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(
      await screen.findByRole("textbox", { name: "Slug-и оммавӣ" }),
    ).toBeDisabled();
  });

  it("паёми муваффақиятро нишон медиҳад ва тугмаи нигоҳдориро хомӯш мекунад", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue(makeProfile({ row_version: 6 }));
    setAuth({ unitPublic: { update } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const order = await screen.findByRole("spinbutton", {
      name: "Тартиби намоиш",
    });
    await user.clear(order);
    await user.type(order, "3");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));
    expect(
      await screen.findByText("Тағйирот нигоҳ дошта шуд."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Нигоҳ доштан" })).toBeDisabled();
  });

  it("409 диалоги версияи кӯҳна медиҳад ва reload дархостро такрор мекунад", async () => {
    const user = userEvent.setup();
    const get = vi.fn().mockResolvedValue(makeProfile());
    const update = vi.fn().mockRejectedValue(conflict());
    setAuth({ unitPublic: { get, update } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const order = await screen.findByRole("spinbutton", {
      name: "Тартиби намоиш",
    });
    await user.clear(order);
    await user.type(order, "2");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));

    const dialog = await screen.findByRole("alertdialog", {
      name: "Сабт тағйир ёфт",
    });
    expect(get).toHaveBeenCalledTimes(1);
    await user.click(
      within(dialog).getByRole("button", { name: "Аз нав бор кардан" }),
    );
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });
});

describe("UnitPublicEditor — нашр ва preview", () => {
  it("нашрро бо row_version даъват мекунад", async () => {
    const user = userEvent.setup();
    const publish = vi.fn().mockResolvedValue(
      makeProfile({
        publication_status: "published",
        is_public: true,
        row_version: 6,
      }),
    );
    setAuth({ unitPublic: { publish } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await user.click(
      await screen.findByRole("button", { name: "Нашр кардан" }),
    );
    await waitFor(() => expect(publish).toHaveBeenCalledWith("unit-1", 5));
    expect(
      await screen.findByText("Объект ба каталог бароварда шуд."),
    ).toBeInTheDocument();
  });

  it("монеаҳои валидатсияи нашрро маҳаллисозишуда нишон медиҳад", async () => {
    const user = userEvent.setup();
    const publish = vi.fn().mockRejectedValue(
      new ApiClientError(400, {
        code: "validation_error",
        message: "Unit cannot be published.",
        details: {
          reason: "UNIT_PUBLISH_VALIDATION_FAILED",
          missing: ["price_missing", "parent_floor_not_published"],
        },
        request_id: "req-3",
      }),
    );
    setAuth({ unitPublic: { publish } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await user.click(
      await screen.findByRole("button", { name: "Нашр кардан" }),
    );
    const blockers = await screen.findByLabelText(
      "Нашр имконнопазир аст — аввал инҳоро ислоҳ кунед:",
    );
    expect(blockers).toHaveTextContent(
      "Нарх гузошта нашудааст, вале намоиши нарх фаъол аст.",
    );
    expect(blockers).toHaveTextContent("Ошёна нашр ё намоён нест.");
  });

  it("монеаҳои аз GET омадаро фавран нишон медиҳад", async () => {
    setAuth({
      profile: makeProfile({ publish_blockers: ["site_not_published"] }),
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(
      await screen.findByText("Сомонаи оммавӣ фаъол ё нашршуда нест."),
    ).toBeInTheDocument();
  });

  it("unpublish тасдиқи дохилиро талаб мекунад", async () => {
    const user = userEvent.setup();
    const unpublish = vi
      .fn()
      .mockResolvedValue(makeProfile({ publication_status: "unpublished" }));
    setAuth({
      profile: makeProfile({
        publication_status: "published",
        is_public: true,
        row_version: 11,
      }),
      unitPublic: { unpublish },
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await user.click(
      await screen.findByRole("button", { name: "Аз нашр гирифтан" }),
    );
    expect(unpublish).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Тасдиқ" }));
    await waitFor(() => expect(unpublish).toHaveBeenCalledWith("unit-1", 11));
  });

  it("preview токенро мегирад ва тирезаи навро мекушояд", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const preview = vi.fn().mockResolvedValue({
      token: "tok",
      expires_in: 300,
      url: "http://demo.localhost:8081/tg/apartments?preview_token=tok",
    });
    setAuth({ unitPublic: { preview } });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await user.click(await screen.findByRole("button", { name: "Пешнамоиш" }));
    await waitFor(() => expect(preview).toHaveBeenCalledWith("unit-1"));
    expect(open).toHaveBeenCalledWith(
      "http://demo.localhost:8081/tg/apartments?preview_token=tok",
      "_blank",
      "noopener,noreferrer",
    );
  });
});

describe("UnitPublicEditor — иҷозатҳо, медиа ва хусусиятҳо", () => {
  it("бе units.public_manage тугмаи нигоҳдорӣ нест", async () => {
    setAuth({ permissions: ["units.public_view_config"] });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await screen.findByRole("textbox", { name: "Slug-и оммавӣ" });
    expect(
      screen.queryByRole("button", { name: "Нигоҳ доштан" }),
    ).not.toBeInTheDocument();
  });

  it("бе units.public_publish ва units.public_preview тугмаҳо нестанд", async () => {
    setAuth({
      permissions: ["units.public_view_config", "units.public_manage"],
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    await screen.findByRole("textbox", { name: "Slug-и оммавӣ" });
    expect(
      screen.queryByRole("button", { name: "Нашр кардан" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Пешнамоиш" }),
    ).not.toBeInTheDocument();
  });

  it("медиаи ҳамин объектро пешниҳод мекунад ва cover_image-ро мегузорад", async () => {
    const user = userEvent.setup();
    const update = vi.fn().mockResolvedValue(makeProfile({ row_version: 6 }));
    setAuth({ unitPublic: { update }, media: [makeMedia()] });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    const select = await screen.findByRole("combobox", {
      name: "Сурати муқова",
    });
    await waitFor(() =>
      expect(
        within(select).getByRole("option", { name: "Муқоваи хона" }),
      ).toBeInTheDocument(),
    );
    await user.selectOptions(select, "file-1");
    await user.click(screen.getByRole("button", { name: "Нигоҳ доштан" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(callArgs(update)[1]).toMatchObject({ cover_image: "file-1" });
  });

  it("бе file.upload майдони боркунӣ ғайрифаъол аст", async () => {
    setAuth({
      permissions: [
        "units.public_view_config",
        "units.public_manage",
        "units.public_media_manage",
      ],
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(
      await screen.findByLabelText("Файли нав бор кунед — Сурати муқова"),
    ).toBeDisabled();
  });

  it("хусусиятҳои объектро нишон медиҳад ва ҳангоми хомӯш будани парчам огоҳ мекунад", async () => {
    setAuth({
      profile: makeProfile({ show_features: false }),
      features: [makeFeature()],
    });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(await screen.findByText(/Балкон/)).toHaveTextContent("Балкон: Ҳа");
    expect(
      screen.getByText("Ҳоло хусусиятҳо дар каталог намоён нестанд."),
    ).toBeInTheDocument();
  });

  it("бе хусусият паёми холӣ медиҳад", async () => {
    setAuth({ features: [] });
    renderWithLocale(<UnitPublicEditor unitId="unit-1" />);
    expect(
      await screen.findByText("Ин объект хусусият надорад."),
    ).toBeInTheDocument();
  });
});
