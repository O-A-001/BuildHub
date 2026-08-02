// Саҳифаи рӯйхати аксияҳо (Phase 4.12).

import {
  buildSectionMetadata,
  SectionPage,
  type SectionConfig,
  type SectionRouteProps,
} from "../../features/content/section";

import "../../features/content/content.css";

const CONFIG: SectionConfig = {
  contentType: "promotion",
  section: "promotions",
  feature: "promotions",
};

export const generateMetadata = (props: SectionRouteProps) =>
  buildSectionMetadata(CONFIG, props);

export default async function PromotionsPage(props: SectionRouteProps) {
  return SectionPage({ config: CONFIG, props });
}
