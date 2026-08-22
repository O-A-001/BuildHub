"use client";

// Як навсозии сохтмон — корти ЯГОНА барои ҳар ду экран (лентаи умумӣ ва
// лентаи як объект).
//
// *** ЧАРО КОМПОНЕНТИ МУШТАРАК ***
// Ду саҳифа ҲАМОН сатри serializer-ро нишон медиҳанд. Нусхаи дуюми JSX
// маънои он дошт, ки як рӯз дар як экран майдони дохилӣ пайдо мешавад ва дар
// дигараш не — ва тести «маълумоти дохилӣ дар DOM нест» танҳо якеро мегирифт.
//
// *** ЧИ ДАР ЭКРАН НЕСТ ***
// UUID-и нашр, лоиҳа ва бино; ҳолати нашр (`published`); ҳар рақами дохилии
// сохтмон. Backend аллакай онҳоро намедиҳад — ин ҷо қоида ТАКРОР мешавад, то
// майдони нави ҷавоб ХУДКОР ба экран наафтад.
//
// *** САНАИ ДАҚИҚИ АНҶОМ ***
// Танҳо `forecast_month` (шакли `MM.YYYY`) ва ҳамеша бо ҷумлаи «ин тахмин
// аст». Агар backend онро надиҳад, бахш умуман нест — «маълумот нест» ин ҷо
// низ як навъ ваъда мебуд.

import React from "react";
import type { Locale } from "@buildhub/i18n";
import type { CustomerProgressPublicationListItem } from "@buildhub/types";
import {
  dateOrNone,
  forecastMonthText,
  progressPercent,
  textOrNone,
  type Translate,
} from "./portalValue";

export function ProgressUpdateCard({
  locale,
  t,
  item,
}: {
  locale: Locale;
  t: Translate;
  item: CustomerProgressPublicationListItem;
}): React.ReactElement {
  // *** ЧАРО АКС FALLBACK ДОРАД ***
  //
  // Сарчашмаи ҳар акс URL-и ИМЗОШУДАИ S3 аст ва он МӮҲЛАТ дорад
  // (`FILE_SIGNED_URL_TTL`). Саҳифае, ки корбар кушода мондааст, пас аз он
  // мӯҳлат аксҳои ШИКАСТА нишон медиҳад — иконкаи хокистарии браузер бо матни
  // `alt`. Дар кабинети муштарӣ ин ба «ширкат чизе пинҳон мекунад» монанд аст,
  // дар ҳоле ки маълумот солим аст.
  //
  // `onError` дар ТАМОМИ `frontend/apps` то ин ҷо ЯГОН БОР истифода нашуда буд.
  // Ҳалли қабулшуда содда аст: акси нобор аз рӯйхат бароварда мешавад. Агар
  // ҳамаи аксҳо биафтанд, ҳамон паёми `photos.empty`-и мавҷуда намоён мешавад —
  // яъне ҳеҷ калиди нави i18n лозим нест ва матн аллакай тарҷумашуда аст.
  const [brokenPhotoIds, setBrokenPhotoIds] = React.useState<readonly string[]>([]);
  const markBroken = React.useCallback((id: string) => {
    setBrokenPhotoIds((current) => (current.includes(id) ? current : [...current, id]));
  }, []);
  const visiblePhotos = item.photos.filter(
    (photo) => photo.url !== null && !brokenPhotoIds.includes(photo.id)
  );

  return (
    <li className="card">
      <div className="card-head">
        <h2>{textOrNone(t, item.title)}</h2>
        {item.period_label === "" ? null : <span className="k">{item.period_label}</span>}
      </div>

      {item.summary === "" ? null : <p className="v">{item.summary}</p>}
      {item.body === "" ? null : <p>{item.body}</p>}

      <dl className="pairs">
        <dt>{t("customerPortal.progress.field.asOf")}</dt>
        <dd>{dateOrNone(locale, t, item.as_of_date)}</dd>

        <dt>{t("customerPortal.progress.field.project")}</dt>
        <dd>{textOrNone(t, item.project.name)}</dd>

        {item.building.name === "" ? null : (
          <>
            <dt>{t("customerPortal.progress.field.building")}</dt>
            <dd>{item.building.name}</dd>
          </>
        )}

        {item.stage_label === "" ? null : (
          <>
            <dt>{t("customerPortal.progress.field.stage")}</dt>
            <dd>{item.stage_label}</dd>
          </>
        )}

        {item.percent === null ? null : (
          <>
            <dt>{t("customerPortal.progress.field.percent")}</dt>
            <dd>{progressPercent(locale, t, item.percent)}</dd>
          </>
        )}

        {item.building_percent === null ? null : (
          <>
            <dt>{t("customerPortal.progress.field.buildingPercent")}</dt>
            <dd>{progressPercent(locale, t, item.building_percent)}</dd>
          </>
        )}

        <dt>{t("customerPortal.progress.field.publishedAt")}</dt>
        <dd>{dateOrNone(locale, t, item.published_at)}</dd>
      </dl>

      {/* Моҳи тахминӣ ТАНҲО вақте пайдо мешавад, ки ширкат онро кушодааст. */}
      {item.forecast_month === null ? null : (
        <p className="k">
          {`${t("customerPortal.progress.field.forecastMonth")}: ${forecastMonthText(
            t,
            item.forecast_month
          )} — ${t("customerPortal.progress.forecast.hint")}`}
        </p>
      )}

      <section>
        <h3>{t("customerPortal.progress.milestones.title")}</h3>
        {item.milestones.length === 0 ? (
          <p className="k">{t("customerPortal.progress.milestones.empty")}</p>
        ) : (
          <ul className="milestones">
            {item.milestones.map((milestone, index) => (
              // Марра калиди устувор надорад (snapshot танҳо ном ва сана
              // дорад), бинобар ин индекс истифода мешавад — рӯйхат ЯХКАРДА
              // аст ва ҳеҷ гоҳ дар ҷои худ тағйир намеёбад.
              <li key={`${milestone.name}-${index}`}>
                {`${textOrNone(t, milestone.name)} — ${dateOrNone(
                  locale,
                  t,
                  milestone.actual_date
                )}`}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>{t("customerPortal.progress.photos.title")}</h3>
        {visiblePhotos.length === 0 ? (
          <p className="k">{t("customerPortal.progress.photos.empty")}</p>
        ) : (
          <ul className="gallery">
            {visiblePhotos.map((photo) => (
              <li key={photo.id}>
                {/* `next/image` ҚАСДАН нест: сарчашма аз S3-и tenant меояд ва
                    домени он дар `next.config.js` пешакӣ маълум нест. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.url ?? ""}
                  alt={
                    photo.caption === "" ? t("customerPortal.progress.photos.alt") : photo.caption
                  }
                  loading="lazy"
                  onError={() => markBroken(photo.id)}
                />
                {photo.caption === "" ? null : <span className="k">{photo.caption}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </li>
  );
}
