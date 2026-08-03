// Саҳифаи як мақола/хабар/саҳифаи статикӣ.
//
// `body_html` тавассути `dangerouslySetInnerHTML` render мешавад — ин ягона
// роҳи нишон додани матни бой аст. Мазмун дар BACKEND ва дар қабати МОДЕЛ
// (`apps/public_site/sanitizer.py`) аллакай тоза шудааст; ин ҷо ҳимояи
// ОХИРИН гузошта мешавад: агар HTML боварибахш набошад, компонент ба матни
// СОФ мегузарад ва ҳеҷ гоҳ коди номаълумро ба DOM намедиҳад.

import Link from "next/link";

import { formatPublishedAt, htmlToText, isTrustedHtml, type Translate } from "./format";
import { CNT } from "./messages";
import type { ContentDetail } from "./types";

export interface ContentArticleProps {
  item: ContentDetail;
  locale: string;
  /** Роҳи пурраи рӯйхати бахш (бо префикси tenant). */
  backHref: string | null;
  t: Translate;
  /** Пешнамоиши имзошуда — нишонаи возеҳ барои таҳриргар. */
  preview?: boolean;
}

export function ContentArticle({
  item,
  locale,
  backHref,
  t,
  preview = false,
}: ContentArticleProps) {
  const published = formatPublishedAt(item.published_at, locale);
  const trusted = isTrustedHtml(item.body_html);

  return (
    <article className="cnt-article">
      {preview ? (
        <p className="cnt-preview-banner" role="status">
          <strong>{t(CNT.previewBadge)}</strong> — {t(CNT.previewNote)}
        </p>
      ) : null}

      <header className="cnt-article-header">
        {item.category ? (
          <p className="cnt-chip cnt-chip-category">{item.category.label}</p>
        ) : null}
        <h1>{item.title}</h1>
        {item.summary ? <p className="cnt-article-summary">{item.summary}</p> : null}
        {published ? (
          <time dateTime={item.published_at ?? undefined} className="cnt-article-date">
            <span className="pub-visually-hidden">{t(CNT.published)}: </span>
            {published}
          </time>
        ) : null}
      </header>

      {item.image ? (
        <figure className="cnt-article-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.image} alt={item.image_alt || item.title} />
        </figure>
      ) : null}

      <div className="cnt-article-body" aria-label={t(CNT.articleBody)}>
        {trusted ? (
          <div dangerouslySetInnerHTML={{ __html: item.body_html }} />
        ) : (
          // Мазмуни ғайриқобилиэътимод ҳамчун МАТН нишон дода мешавад: беҳтар
          // аст, ки корбар матни хом бинад, назар ба он ки коди номаълум иҷро
          // шавад.
          <p>{htmlToText(item.body_html)}</p>
        )}
      </div>

      {item.cta ? (
        <p className="cnt-article-cta">
          <a href={item.cta.url} className="pub-cta" rel="noopener noreferrer nofollow">
            {item.cta.label}
          </a>
        </p>
      ) : null}

      {backHref ? (
        <p className="cnt-article-back">
          <Link href={backHref}>{t(CNT.backToList)}</Link>
        </p>
      ) : null}
    </article>
  );
}
