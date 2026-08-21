// Тести 404-и локализатсияшуда: забон аз useParams (сегменти [locale]) хонда
// мешавад; қимати вайрон -> пешфарзи система; истиноди бозгашт ба ҳамон забон.

import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import NotFound from "../../[locale]/not-found";
import { renderWithTenant } from "./_harness/fixtures";
import { resetNavigation, setTestParams } from "./_harness/nextNavigation";

describe("NotFound (404-и локализатсияшуда)", () => {
  beforeEach(() => {
    resetNavigation("/tg/nowhere");
  });

  it("shows the Tajik text and home link for locale=tg", () => {
    setTestParams({ locale: "tg" });
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Саҳифа ёфт нашуд" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ба саҳифаи асосӣ" })).toHaveAttribute(
      "href",
      "/tg"
    );
  });

  it("shows the Russian text for locale=ru", () => {
    setTestParams({ locale: "ru" });
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/ru");
  });

  it("falls back to the default locale for an unknown segment", () => {
    setTestParams({ locale: "fr" });
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Саҳифа ёфт нашуд" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ба саҳифаи асосӣ" })).toHaveAttribute(
      "href",
      "/tg"
    );
  });

  // *** РЕГРЕССИЯ: тугмаи МУРДА дар режими роҳ `/c/<slug>` ***
  // Дар ин режим middleware URL-ро rewrite мекунад ва саҳифа slug-ро дар
  // `usePathname()` НАМЕБИНАД. То ислоҳ href `"/tg"` буд ва боздидкунандаро аз
  // 404 ба 404-и дигар мебурд (ЧЕНИ ЗИНДА: `GET /tg?_rsc=... -> 404` дар
  // ҳашт саҳифаи feature-и хомӯши tenant-и QA).
  it("keeps the /c/<slug> prefix on the home link in path mode", () => {
    setTestParams({ locale: "tg" });
    renderWithTenant(<NotFound />, { prefix: "/c/acme" });
    expect(screen.getByRole("link", { name: "Ба саҳифаи асосӣ" })).toHaveAttribute(
      "href",
      "/c/acme/tg"
    );
  });

  // Режими ЗЕРСОҲА (`acme.example.com`) префикс надорад — рафтори пештара
  // бетағйир мемонад ҳатто вақте провайдер ҳаст.
  it("keeps the bare locale link in subdomain mode", () => {
    setTestParams({ locale: "ru" });
    renderWithTenant(<NotFound />, { locale: "ru", prefix: "" });
    expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/ru");
  });
});
