// Саҳифаи рӯйхати хабарҳо (Phase 4.12).
//
// Тамоми мантиқ дар `app/features/content/section.tsx` аст — ин файл танҳо
// конфигуратсияи route аст, то чор бахш аз ҳам дур нашаванд.

import {
  buildSectionMetadata,
  SectionPage,
  type SectionConfig,
  type SectionRouteProps,
} from "../../features/content/section";

import "../../features/content/content.css";

const CONFIG: SectionConfig = { contentType: "news", section: "news", feature: "blog" };

export const generateMetadata = (props: SectionRouteProps) =>
  buildSectionMetadata(CONFIG, props);

export default async function NewsPage(props: SectionRouteProps) {
  return SectionPage({ config: CONFIG, props });
}
