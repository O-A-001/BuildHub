import Link from "next/link";

import type { PublicBuildingCard } from "../../lib/types";

export function BuildingCard({
  building,
  prefix,
  locale,
  analyticsEvent,
  labels,
}: {
  building: PublicBuildingCard;
  prefix: string;
  locale: string;
  analyticsEvent?: string;
  labels: { floors: string; available: string; progress: string };
}) {
  const href =
    building.detail_path ||
    `/${locale}/projects/${building.project_slug}/buildings/${building.slug}`;
  return (
    <article className="building-card">
      <Link
        href={`${prefix}${href}`}
        className="building-card-media"
        data-analytics-event={analyticsEvent}
      >
        {building.image ? (
          <img
            src={building.image}
            alt={building.image_alt}
            width={720}
            height={480}
            loading="lazy"
          />
        ) : (
          <span className="project-image-fallback" aria-hidden="true">
            {building.title.slice(0, 1)}
          </span>
        )}
      </Link>
      <div className="building-card-body">
        <span className="project-status">{building.status}</span>
        <h3>
          <Link href={`${prefix}${href}`} data-analytics-event={analyticsEvent}>
            {building.title}
          </Link>
        </h3>
        <p>{building.code}</p>
        <dl className="building-card-facts">
          <div>
            <dt>{labels.floors}</dt>
            <dd>{building.floors_count}</dd>
          </div>
          <div>
            <dt>{labels.available}</dt>
            <dd>{building.available_units}</dd>
          </div>
          {building.progress !== null ? (
            <div>
              <dt>{labels.progress}</dt>
              <dd>{building.progress}%</dd>
            </div>
          ) : null}
        </dl>
      </div>
    </article>
  );
}
