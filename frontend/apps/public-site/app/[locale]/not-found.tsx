"use client";

// 404-и локализатсияшуда (қарордод §7.5): роҳи номаълум ва route-и feature-и
// хомӯш ба ҳамин экран меоянд ([...rest]/page.tsx notFound() медиҳад).
//
// not-found.tsx аз Next параметр намегирад, бинобар ин забон аз useParams
// хонда мешавад (компоненти клиентӣ).

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { isPublicLocale } from "../../lib/tenant";

export default function NotFound(): React.ReactElement {
  const params = useParams<{ locale?: string }>();
  const raw = typeof params?.locale === "string" ? params.locale : "";
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;

  return (
    <div className="pub-status-page">
      <div>
        <h1>{translate(locale, "public.errors.notFound.title")}</h1>
        <p>{translate(locale, "public.errors.notFound.text")}</p>
        <Link className="pub-cta" href={`/${locale}`}>
          {translate(locale, "public.errors.notFound.backHome")}
        </Link>
      </div>
    </div>
  );
}
