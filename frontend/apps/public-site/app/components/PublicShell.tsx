"use client";

// Қабати пурраи сайти tenant: skip-link, header, мазмуни асосӣ, footer —
// ҳама дар дохили TenantProvider. Layout-и решагӣ инро дар <body> мегузорад;
// ҷудо кардан ба компоненти алоҳида render-и онро дар vitest (jsdom) бе
// html/body имконпазир мекунад.

import React from "react";
import type { Locale } from "@buildhub/i18n";

import type { SiteBootstrap } from "../../lib/types";
import { PublicFooter } from "./PublicFooter";
import { PublicHeader } from "./PublicHeader";
import { MAIN_CONTENT_ID, SkipToContent } from "./SkipToContent";
import { TenantProvider } from "./TenantProvider";

export interface PublicShellProps {
  bootstrap: SiteBootstrap;
  locale: Locale;
  prefix: string;
  children: React.ReactNode;
}

export function PublicShell({
  bootstrap,
  locale,
  prefix,
  children,
}: PublicShellProps): React.ReactElement {
  return (
    <TenantProvider bootstrap={bootstrap} locale={locale} prefix={prefix}>
      <SkipToContent />
      <PublicHeader />
      <main id={MAIN_CONTENT_ID}>{children}</main>
      <PublicFooter />
    </TenantProvider>
  );
}
