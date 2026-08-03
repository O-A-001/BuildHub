// robots.txt-и сайти tenant (қарордод §7): сиёсат аз
// `GET /api/public/v1/site/robots/` меояд (`{index, follow}`), матнро худи
// frontend месозад.
//
// Қоидаи бехатар: ҳар ҳолати номуайян (сайт дастнорас, хатои шабака, муҳити
// ғайриистеҳсолӣ) -> пурра disallow, то сайти нашрнашуда ё муҳити dev ҳеҷ гоҳ
// index нашавад.
//
// ЧАРО ИН ҶО ҲЕҶ `Disallow`-и РОҲИ АЛОҲИДА НЕСТ (Phase 4.14, қарори қасдона):
// саҳифаҳои `/search`, `/compare`, `/favorites`, ошёна ва ҳар варианти
// филтрдор аллакай `<meta name="robots" content="noindex">` эълон мекунанд.
// Бастани ҳамон роҳ дар robots.txt натиҷаи МУҚОБИЛ медиҳад: crawler саҳифаро
// умуман намекушояд, `noindex`-ро ҲЕҶ ГОҲ намебинад, ва URL метавонад дар
// натиҷаҳо бе тавсиф боқӣ монад. Ду асбоб ду вазифаи гуногун доранд —
// robots.txt бюҷети crawl-ро идора мекунад, `noindex` индексро.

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

  // `context.origin` холӣ = host-и эътимоднок нест (ниг. `trustedHost`).
  // Бе шахсияти боварибахши сайт ҳеҷ чиз эълон намешавад — `Sitemap:`-и бо
  // host-и бегона сохташуда crawler-ро ба соҳаи ҳамлагар мебурд.
  if (!indexable || context.origin === "") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }

  return {
    rules: { userAgent: "*", allow: "/" },
    // `host` соҳаи КАНОНИКИИ tenant-ро эълон мекунад: як сайт метавонад ҳам
    // зерсоҳа ва ҳам custom domain дошта бошад, ва бе ин crawler ҳардуро ду
    // сайти ҷудогона мешуморад.
    host: context.host ?? undefined,
    sitemap: `${context.origin}${context.prefix}/sitemap.xml`,
  };
}
