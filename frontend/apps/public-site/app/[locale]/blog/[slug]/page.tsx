// Саҳифаи як мақолаи блог (Phase 4.12).

import {
  ArticlePage,
  buildArticleMetadata,
  type ArticleConfig,
  type ArticleRouteProps,
} from "../../../features/content/article";

import "../../../features/content/content.css";

const CONFIG: ArticleConfig = { contentType: "blog", section: "blog", feature: "blog" };

export const generateMetadata = (props: ArticleRouteProps) =>
  buildArticleMetadata(CONFIG, props);

export default async function BlogArticlePage(props: ArticleRouteProps) {
  return ArticlePage({ config: CONFIG, props });
}
