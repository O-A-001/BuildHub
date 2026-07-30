// Middleware-и сайти оммавӣ (қарордод §7):
//
//   1. Tenant: аз host (`<slug>.<base>`) ё аз роҳи `/c/<slug>` slug ёфта, ба
//      дархост сарлавҳаи `x-public-site-slug` гузошта мешавад — онро ТАНҲО
//      ҳамин middleware мегузорад ва қабати сервер (lib/bootstrap.ts) ба
//      backend мерасонад. Аз query parameter ҲЕҶ ГОҲ (қарордод §3.3).
//   2. Locale: роҳи бе сегменти locale ба `/<locale>/...` redirect мешавад;
//      забон аз cookie `bh.public.locale`, вагарна пешфарзи система (tg).
//      Пешфарзи ТЕНАНТ дар middleware дастрас нест (bootstrap талаб мекард);
//      қарори қабулшуда: cookie -> tg (ниг. ҳисоботи agent).
//   3. Роҳи `/c/<slug>` ба роҳи бе префикс rewrite мешавад ва префикс ба
//      сарлавҳаи `x-public-site-prefix` меравад, то истинодҳо онро нигоҳ доранд.

import { NextResponse, type NextRequest } from "next/server";

import {
  PUBLIC_LOCALE_COOKIE,
  PUBLIC_PREFIX_HEADER,
  PUBLIC_SLUG_HEADER,
  localeForRedirect,
  parseBaseDomains,
  slugFromHost,
  splitPathLocale,
  splitPathSlug,
} from "./lib/tenant";

/** Роҳҳое, ки redirect-и locale ба онҳо дахл надорад. */
function isBypassedPath(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    /\.[^/]+$/.test(pathname) // файлҳо: robots.txt, sitemap.xml, favicon.ico ...
  );
}

export function middleware(request: NextRequest): NextResponse {
  const url = request.nextUrl.clone();

  // --- tenant: роҳи /c/<slug> ё зерсоҳа ---
  const pathResult = splitPathSlug(url.pathname);
  const baseDomains = parseBaseDomains(process.env.PUBLIC_BASE_DOMAINS);
  const slug = pathResult.slug ?? slugFromHost(request.headers.get("host"), baseDomains);

  const requestHeaders = new Headers(request.headers);
  if (slug) requestHeaders.set(PUBLIC_SLUG_HEADER, slug);
  else requestHeaders.delete(PUBLIC_SLUG_HEADER); // сарлавҳаи беруна қабул намешавад
  requestHeaders.set(PUBLIC_PREFIX_HEADER, pathResult.prefix);

  const pathname = pathResult.pathname;

  // --- роҳҳои техникӣ: бе redirect, вале бо сарлавҳаҳои tenant ---
  if (isBypassedPath(pathname)) {
    if (pathResult.prefix !== "") {
      url.pathname = pathname;
      return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
    }
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // --- locale ---
  const { locale } = splitPathLocale(pathname);
  if (locale === null) {
    const target = localeForRedirect(request.cookies.get(PUBLIC_LOCALE_COOKIE)?.value);
    url.pathname = `${pathResult.prefix}/${target}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  if (pathResult.prefix !== "") {
    url.pathname = pathname;
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // favicon-ро Next худаш медиҳад; боқимонда аз middleware мегузарад, то
  // сарлавҳаи tenant ҳатто барои robots.txt/sitemap.xml гузошта шавад.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
