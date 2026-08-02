// Саҳифаи як хабар (Phase 4.12) — мантиқ дар `features/content/article.tsx`.

import {
  ArticlePage,
  buildArticleMetadata,
  type ArticleConfig,
  type ArticleRouteProps,
} from "../../../features/content/article";

import "../../../features/content/content.css";

const CONFIG: ArticleConfig = { contentType: "news", section: "news", feature: "blog" };

export const generateMetadata = (props: ArticleRouteProps) =>
  buildArticleMetadata(CONFIG, props);

export default async function NewsArticlePage(props: ArticleRouteProps) {
  return ArticlePage({ config: CONFIG, props });
}
