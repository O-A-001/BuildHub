// Catch-all-и дохили locale.
//
// ДУ ВАЗИФА ДАР ЯК СЕГМЕНТ
// ------------------------
// Next.js дар ЯК сатҳ ду сегменти динамикии гуногун (`[pageSlug]` ва
// `[...rest]`) намегузорад — build бо хатои «different slug names for the same
// dynamic path» меафтад. Бинобар ин ҳамин route ҳарду корро мекунад:
//
//   * ЯК сегменти дурусти slug (`/tg/privacy`) → саҳифаи СТАТИКИИ CMS
//     (`content_type="page"`), чунки backend маҳз ҳамин роҳро ба sitemap
//     менависад (`services_content._detail_path`: `/{locale}/{slug}`). То
//     васлкунӣ ҳар саҳифаи статикӣ дар sitemap буд, вале 404 медод — ин ба
//     Search Console ҳамчун «Submitted URL not found» мерасид.
//   * ҳар чизи дигар — роҳи чуқур, slug-и бегона, саҳифаи нонашр, tenant-и
//     дигар, route-и feature-и хомӯш (масалан `/tg/projects` вақте
//     `features.projects=false`) — ҳамон 404-и локализатсияшуда (қарордод
//     §7.5). Ин қоида дар `StaticPageRoute` иҷро мешавад, на ин ҷо.
//
// Тамоми мантиқ дар `features/content/staticPage.tsx` аст; ин файл танҳо
// васлкунанда мемонад — ҳамон намунаи `news/page.tsx` ва `blog/page.tsx`.

import {
  buildStaticPageMetadata,
  StaticPageRoute,
  type StaticPageRouteProps,
} from "../../features/content/staticPage";

import "../../features/content/content.css";

export const generateMetadata = (props: StaticPageRouteProps) =>
  buildStaticPageMetadata(props);

export default async function CatchAllPage(props: StaticPageRouteProps) {
  return StaticPageRoute(props);
}
