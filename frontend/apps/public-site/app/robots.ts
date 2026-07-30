// robots.txt-и сайти tenant (қарордод §7): сиёсат аз
// `GET /api/public/v1/site/robots/` меояд (`{index, follow}`), матнро худи
// frontend месозад.
//
// Қоидаи бехатар: ҳар ҳолати номуайян (сайт дастнорас, хатои шабака, муҳити
// ғайриистеҳсолӣ) -> пурра disallow, то сайти нашрнашуда ё муҳити dev ҳеҷ гоҳ
// index нашавад.

import type { MetadataRoute } from "next";

import { fetchSiteResource, publicRequestContext } from "../lib/bootstrap";

interface RobotsPolicy {
  index: boolean;
  follow: boolean;
}

// Metadata route output-ро Next худ аз худ cache мекунад; policy-и publish бояд
// фавран иваз шавад, бинобар ин танҳо fetch no-store кофӣ нест.
export const dynamic = "force-dynamic";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const [policy, context] = await Promise.all([
    fetchSiteResource<RobotsPolicy>("/site/robots/"),
    publicRequestContext(),
  ]);

  const indexable =
    policy !== null && policy.index === true && process.env.NODE_ENV === "production";

  if (!indexable) {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: `${context.origin}${context.prefix}/sitemap.xml`,
  };
}
