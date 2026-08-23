import Link from "next/link";
import type { Locale } from "@buildhub/i18n";

import type { PublicProjectCard as ProjectCardType } from "../../lib/types";
import { IconArrowRight, IconStar } from "./icons";

const localeTag: Record<Locale, string> = {
  tg: "tg-TJ",
  ru: "ru-RU",
  en: "en-US",
};

const words: Record<
  Locale,
  { from: string; units: string; progress: string; details: string; featured: string }
> = {
  tg: {
    from: "аз",
    units: "хона дастрас",
    progress: "Пешрафт",
    details: "Муфассал",
    featured: "Барҷаста",
  },
  ru: {
    from: "от",
    units: "квартир доступно",
    progress: "Прогресс",
    details: "Подробнее",
    featured: "Избранный",
  },
  en: {
    from: "from",
    units: "homes available",
    progress: "Progress",
    details: "View project",
    featured: "Featured",
  },
};

export function ProjectCard({
  project,
  locale,
  prefix,
  analyticsEvent,
}: {
  project: ProjectCardType;
  locale: Locale;
  prefix: string;
  analyticsEvent?: string;
}) {
  const text = words[locale];
  const href = `${prefix}${project.detail_path ?? `/${locale}/projects/${project.slug ?? ""}`}`;
  const price = project.starting_price
    ? new Intl.NumberFormat(localeTag[locale], {
        maximumFractionDigits: 0,
      }).format(Number(project.starting_price))
    : null;
  return (
    <article className="project-card">
      <Link
        href={href}
        className="project-card-media"
        aria-label={`${text.details}: ${project.title}`}
        data-analytics-event={analyticsEvent}
      >
        {project.image ? (
          <img
            src={project.image}
            alt={project.image_alt ?? project.title}
            width={640}
            height={400}
            loading="lazy"
          />
        ) : (
          <span className="project-image-fallback" aria-hidden="true">
            BH
          </span>
        )}
        {project.is_featured ? (
          // Ситора ороишӣ аст; маъно бо матни пинҳон мерасад, на танҳо бо ранг.
          <span className="project-featured">
            <IconStar size={16} />
            <span className="pub-visually-hidden">{text.featured}</span>
          </span>
        ) : null}
      </Link>
      <div className="project-card-body">
        <div className="project-card-topline">
          <span className="project-status">{project.status}</span>
          {project.progress !== null && project.progress !== undefined ? (
            <span>
              {text.progress}: {project.progress}%
            </span>
          ) : null}
        </div>
        <h2>
          <Link href={href} data-analytics-event={analyticsEvent}>
            {project.title}
          </Link>
        </h2>
        {project.location ? (
          <p className="project-location">{project.location}</p>
        ) : null}
        {project.short_description ? <p>{project.short_description}</p> : null}
        <div className="project-card-facts">
          {price ? (
            <strong className="project-card-price">
              {text.from} {price} {project.currency}
            </strong>
          ) : (
            <span>—</span>
          )}
          {project.available_units > 0 ? (
            <span>
              {project.available_units} {text.units}
            </span>
          ) : null}
        </div>
        <Link
          className="project-card-link"
          href={href}
          data-analytics-event={analyticsEvent}
        >
          {text.details}
          <IconArrowRight size={16} />
        </Link>
      </div>
    </article>
  );
}
