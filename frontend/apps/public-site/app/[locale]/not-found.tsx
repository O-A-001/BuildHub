"use client";

// 404-и локализатсияшуда (қарордод §7.5): роҳи номаълум ва route-и feature-и
// хомӯш ба ҳамин экран меоянд ([...rest]/page.tsx notFound() медиҳад).
//
// not-found.tsx аз Next параметр намегирад, бинобар ин забон аз useParams
// хонда мешавад (компоненти клиентӣ).
//
// *** ЧАРО ИСТИНОД ПРЕФИКСИ TENANT-РО МЕГИРАД — ИН ҶО ТУГМАИ МУРДА БУД ***
// Дар режими РОҲ (`/c/<slug>/tg/...`) middleware URL-ро rewrite мекунад:
// `usePathname()` дигар slug-ро надорад ва href-и `/${locale}` ба origin-и
// БЕ tenant меафтад. ЧЕНИ ЗИНДА (Chromium, стеки корӣ, tenant-и
// `qa-construction-1787164616`): ҳашт саҳифаи feature-и хомӯш ин экранро
// нишон медоданд ва prefetch-и худи истинод дар console 404 медод —
//     GET http://localhost:8081/tg?_rsc=... -> 404
// яъне «Ба саҳифаи асосӣ» боздидкунандаро аз як 404 ба 404-и ДИГАР мебурд.
// Префикс аз ҳамон сарчашмаи серверӣ меояд, ки ҳамаи истинодҳои дигар
// (`TenantProvider.prefix` <- сарлавҳаи `x-public-site-prefix`), бинобар ин
// SSR ва hydration ЯК қиматро мебинанд. Дар режими зерсоҳа он `""` аст ва
// рафтори пештара бетағйир мемонад.

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { useTenantPrefix } from "../components/TenantProvider";
import { isPublicLocale } from "../../lib/tenant";

export default function NotFound(): React.ReactElement {
  const params = useParams<{ locale?: string }>();
  const raw = typeof params?.locale === "string" ? params.locale : "";
  const locale = isPublicLocale(raw) ? raw : DEFAULT_LOCALE;
  const prefix = useTenantPrefix();

  return (
    <div className="pub-status-page">
      <div>
        <h1>{translate(locale, "public.errors.notFound.title")}</h1>
        <p>{translate(locale, "public.errors.notFound.text")}</p>
        <Link className="pub-cta" href={`${prefix}/${locale}`}>
          {translate(locale, "public.errors.notFound.backHome")}
        </Link>
      </div>
    </div>
  );
}
