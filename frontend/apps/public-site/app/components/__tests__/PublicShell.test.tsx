// Тести қабати пурраи сайт (PublicShell): skip-link, header, main бо ID-и
// мувофиқ ба skip-link, footer — ҳама дар дохили TenantProvider.

import React from "react";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { buildThemeStyle } from "../../../lib/theme";
import { PublicShell } from "../PublicShell";
import { MAIN_CONTENT_ID } from "../SkipToContent";
import { resetNavigation } from "./_harness/nextNavigation";
import { makeBootstrap } from "./_harness/fixtures";

describe("PublicShell", () => {
  beforeEach(() => {
    resetNavigation("/tg");
  });

  it("renders skip-link, header, main content and footer", () => {
    render(
      <PublicShell bootstrap={makeBootstrap()} locale="tg" prefix="">
        <p>Мазмуни санҷишӣ</p>
      </PublicShell>
    );

    const skip = screen.getByRole("link", { name: "Гузаштан ба мазмуни асосӣ" });
    expect(skip).toHaveAttribute("href", `#${MAIN_CONTENT_ID}`);

    expect(screen.getByRole("banner")).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", MAIN_CONTENT_ID);
    expect(main).toHaveTextContent("Мазмуни санҷишӣ");
    expect(screen.getByRole("contentinfo")).toBeInTheDocument();
  });

  it("applies the tenant theme as --pub-* CSS variables (SSR style attribute)", () => {
    // Ҳамон тавре ки layout-и решагӣ мекунад: buildThemeStyle -> атрибути style.
    const bootstrap = makeBootstrap();
    const style = buildThemeStyle(bootstrap.theme) as React.CSSProperties;
    const { container } = render(
      <div style={style}>
        <PublicShell bootstrap={bootstrap} locale="tg" prefix="">
          <p>Мазмун</p>
        </PublicShell>
      </div>
    );
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper.style.getPropertyValue("--pub-color-primary")).toBe("#1d4ed8");
    expect(wrapper.style.getPropertyValue("--pub-color-background")).toBe("#ffffff");
    expect(wrapper.style.getPropertyValue("--pub-font-heading")).toContain("'Inter'");
  });

  it("keeps the skip-link as the first focusable element", () => {
    const { container } = render(
      <PublicShell bootstrap={makeBootstrap()} locale="tg" prefix="">
        <p>Мазмун</p>
      </PublicShell>
    );
    const firstAnchor = container.querySelector("a");
    expect(firstAnchor).toHaveClass("pub-skip");
  });
});
