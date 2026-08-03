// Фикстураҳо ва ёвари render барои тестҳои компонентҳои public-site.
//
// `makeBootstrap()` объекти пурраи қарордоди bootstrap-ро месозад (§5-и
// PHASE_4_1_DISCOVERY_TJ.md) бо қиматҳои воқеъбинона; тест метавонад ҳар
// қисмашро бо `overrides` иваз кунад (масалан контактҳои холӣ ё feature-и
// фаъол). `renderWithTenant` компонентро дар дохили TenantProvider render
// мекунад — ҳамон тавре ки PublicShell дар маҳсулот мекунад.

import React from "react";
import { render, type RenderResult } from "@testing-library/react";
import type { Locale } from "@buildhub/i18n";

import type { SiteBootstrap } from "../../../../lib/types";
import { TenantProvider } from "../../TenantProvider";

/** Bootstrap-и пурраи санҷишӣ; ҳар қисмаш бо overrides иваз мешавад. */
export function makeBootstrap(overrides: Partial<SiteBootstrap> = {}): SiteBootstrap {
  return {
    tenant: { slug: "acme", public_id: "11111111-1111-4111-8111-111111111111" },
    site: { name: "Acme Build", tagline: "Хонаи орзуи шумо", status: "published" },
    company: {
      name: "Acme Build LLC",
      description: "Ширкати сохтмонии Acme аз соли 2015 фаъолият дорад.",
      logo_url: null,
      contacts: {
        phone: "+992 900 00 00 01",
        email: "info@acme.example",
        whatsapp: "+992900000001",
        telegram: "@acmebuild",
        instagram: null,
        facebook: null,
        youtube: null,
      },
      address: "к. Душанбе, х. Рӯдакӣ 1",
      map: { lat: 38.5598, lng: 68.787 },
      stats: { completed_projects: 3, active_projects: 2, delivered_units: 120 },
    },
    theme: {
      colors: {
        primary: "#1d4ed8",
        secondary: "#0f172a",
        accent: "#f59e0b",
        background: "#ffffff",
        surface: "#f8fafc",
        text: "#0f172a",
      },
      fonts: { heading: "Inter", body: "Inter" },
      header_style: "default",
      footer_style: "default",
    },
    locales: { default: "tg", supported: ["tg", "ru", "en"] },
    navigation: [],
    features: {
      projects: false,
      apartments: false,
      favorites: false,
      compare: false,
      reservations: false,
      mortgage: false,
      map: false,
      blog: false,
      promotions: false,
      contact_form: false,
    },
    seo: {
      title: "Acme Build",
      description: "Сохтмони манзил дар Душанбе",
      keywords: "сохтмон, манзил",
      robots_index: true,
      robots_follow: true,
    },
    analytics: null,
    branding: { logo: null, logo_dark: null, favicon: null, og_image: null },
    ...overrides,
  };
}

export interface RenderWithTenantOptions {
  bootstrap?: SiteBootstrap;
  locale?: Locale;
  prefix?: string;
}

/** Render дар дохили TenantProvider — контексти ҳатмии компонентҳои public. */
export function renderWithTenant(
  ui: React.ReactElement,
  { bootstrap = makeBootstrap(), locale = "tg", prefix = "" }: RenderWithTenantOptions = {}
): RenderResult {
  return render(
    <TenantProvider bootstrap={bootstrap} locale={locale} prefix={prefix}>
      {ui}
    </TenantProvider>
  );
}
