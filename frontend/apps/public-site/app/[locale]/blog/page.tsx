// Саҳифаи рӯйхати блог (Phase 4.12).

import {
  buildSectionMetadata,
  SectionPage,
  type SectionConfig,
  type SectionRouteProps,
} from "../../features/content/section";

import "../../features/content/content.css";

const CONFIG: SectionConfig = { contentType: "blog", section: "blog", feature: "blog" };

export const generateMetadata = (props: SectionRouteProps) =>
  buildSectionMetadata(CONFIG, props);

export default async function BlogPage(props: SectionRouteProps) {
  return SectionPage({ config: CONFIG, props });
}
