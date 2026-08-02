// Саҳифаи як аксия (Phase 4.12).

import {
  ArticlePage,
  buildArticleMetadata,
  type ArticleConfig,
  type ArticleRouteProps,
} from "../../../features/content/article";

import "../../../features/content/content.css";

const CONFIG: ArticleConfig = {
  contentType: "promotion",
  section: "promotions",
  feature: "promotions",
};

export const generateMetadata = (props: ArticleRouteProps) =>
  buildArticleMetadata(CONFIG, props);

export default async function PromotionPage(props: ArticleRouteProps) {
  return ArticlePage({ config: CONFIG, props });
}
