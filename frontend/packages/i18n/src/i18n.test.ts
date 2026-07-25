import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, errorMessage, LOCALES, translate } from "./index";

describe("i18n", () => {
  it("has tg as the default locale and both tg/ru available", () => {
    expect(DEFAULT_LOCALE).toBe("tg");
    expect(LOCALES).toEqual(["tg", "ru"]);
  });

  it("translates known keys per locale", () => {
    expect(translate("tg", "auth.login")).toBe("Ворид шудан");
    expect(translate("ru", "auth.login")).toBe("Войти");
  });

  it("falls back to the key when missing", () => {
    expect(translate("tg", "does.not.exist")).toBe("does.not.exist");
  });

  it("maps backend error codes to localized messages", () => {
    expect(errorMessage("tg", "invalid_credentials")).toContain("нодуруст");
    expect(errorMessage("ru", "permission_denied")).toContain("Доступ");
  });

  it("uses internal_error fallback for unknown codes", () => {
    expect(errorMessage("tg", "totally_unknown_code")).toBe(translate("tg", "error.internal_error"));
  });

  it("has the Phase-2 inventory nav keys in both locales", () => {
    for (const key of ["nav.projects", "nav.inventory"]) {
      expect(translate("tg", key)).not.toBe(key);
      expect(translate("ru", key)).not.toBe(key);
    }
  });
});
