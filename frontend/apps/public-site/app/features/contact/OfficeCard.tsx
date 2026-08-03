// Корти як офис: суроға, тамос, соатҳои корӣ ва роҳи расидан (Phase 4.13).
//
// Компоненти СЕРВЕРӢ аст (ҳеҷ `use client`): дар он ҳеҷ ҳолат ва ҳеҷ
// event-handler нест, бинобар ин ҳеҷ як байти он ба bundle-и браузер
// намеравад. Ҳамин муҳим аст: саҳифаи офисҳо ва саҳифаи тамос ҳарду ин
// кортро дар SSR render мекунанд ва меҳмони бе JS маълумоти пурраро мебинад.
//
// ҚОИДАИ БЕХАТАРӢ: блоки холӣ render НАМЕШАВАД. Агар backend `phones: []`
// дода бошад (яъне таҳриргар намоиши телефонро хомӯш кардааст), корт сарлавҳаи
// «Телефон»-и холиро НАМЕГУЗОРАД — вагарна меҳмон гумон мекард, ки маълумот
// гум шудааст.

import React from "react";

import { CONTACT, officeTypeKey, type Translate } from "./messages";
import {
  addressLine,
  hasPublicCoordinates,
  hoursText,
  mailtoHref,
  sortedHours,
  telHref,
  weekdayText,
} from "./format";
import type { PublicOffice } from "./types";

export interface OfficeCardProps {
  office: PublicOffice;
  t: Translate;
  /** Сарлавҳаи корт: `h2` дар рӯйхат, `h3` дар дохили саҳифаи дигар. */
  headingLevel?: "h2" | "h3";
}

export function OfficeCard({ office, t, headingLevel = "h2" }: OfficeCardProps) {
  const Heading = headingLevel;
  // Зерсарлавҳа ҲАМЕША ЯК зина поёнтар аз сарлавҳаи корт аст. Ин на ороиш,
  // балки қоидаи `axe` (`heading-order`) мебошад: ҷаҳиши h2 → h4 навигатсияи
  // хонандаи экранро вайрон мекунад — корбар гумон мекунад, ки як бахшро
  // гум кардааст.
  const SubHeading = headingLevel === "h2" ? "h3" : "h4";
  const address = addressLine(office);
  const hours = sortedHours(office.working_hours);
  const showCoordinates = hasPublicCoordinates(office);

  return (
    <article
      className="pub-office-card"
      data-office={office.key}
      data-primary={office.is_primary ? "true" : undefined}
      aria-label={`${t(CONTACT.officeA11yCard)}: ${office.title}`}
    >
      <header className="pub-office-head">
        <Heading className="pub-office-title">{office.title}</Heading>
        <p className="pub-office-type">{t(officeTypeKey(office.office_type))}</p>
        {office.is_primary ? (
          <p className="pub-office-badge">{t(CONTACT.primaryBadge)}</p>
        ) : null}
      </header>

      {office.description ? <p className="pub-office-text">{office.description}</p> : null}

      <dl className="pub-office-facts">
        {address ? (
          <div>
            <dt>{t(CONTACT.officeAddress)}</dt>
            <dd>{address}</dd>
          </div>
        ) : null}

        {office.phones.length > 0 ? (
          <div>
            <dt>{t(CONTACT.officePhones)}</dt>
            <dd>
              <ul className="pub-office-list">
                {office.phones.map((phone) => (
                  <li key={phone}>
                    <a href={telHref(phone)}>{phone}</a>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}

        {office.emails.length > 0 ? (
          <div>
            <dt>{t(CONTACT.officeEmails)}</dt>
            <dd>
              <ul className="pub-office-list">
                {office.emails.map((email) => (
                  <li key={email}>
                    <a href={mailtoHref(email)}>{email}</a>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
      </dl>

      {hours.length > 0 ? (
        <section className="pub-office-hours">
          <SubHeading>{t(CONTACT.officeHours)}</SubHeading>
          {/* Ҷадвали воқеӣ, на рӯйхати `div`: хонандаи экран сатрҳоро ҳамчун
              ҷуфти «рӯз → вақт» мехонад ва фарқи рӯзи истироҳатро мефаҳмад. */}
          <table>
            <tbody>
              {hours.map((row) => (
                <tr key={row.day} data-closed={row.is_closed ? "true" : undefined}>
                  <th scope="row">{weekdayText(row.day, t)}</th>
                  <td>{hoursText(row, t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {office.directions ? (
        <section className="pub-office-directions">
          <SubHeading>{t(CONTACT.officeDirections)}</SubHeading>
          <p>{office.directions}</p>
        </section>
      ) : null}

      {showCoordinates && office.map_url && office.geo_uri ? (
        <p className="pub-office-actions">
          <a href={office.map_url} target="_blank" rel="noopener noreferrer">
            {t(CONTACT.officeShowOnMap)}
          </a>{" "}
          <a href={office.geo_uri}>{t(CONTACT.officeNavigate)}</a>{" "}
          <span className="pub-office-hint">{t(CONTACT.officeExternalHint)}</span>
        </p>
      ) : null}
    </article>
  );
}

export default OfficeCard;
