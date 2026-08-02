// Рӯйхати офисҳо бо харита (Phase 4.13).
//
// Компоненти СЕРВЕРӢ: маълумот дар SSR меояд, бинобар ин меҳмони бе JS ва
// crawler рӯйхати ПУРРАи офисҳоро бо суроға, телефон ва соатҳо мебинанд.
// Танҳо худи харита клиентист (`OfficeMap`) ва он ИЛОВА ба рӯйхат аст, на
// ҷойгузини он — ҳамон қоидаи Phase 4.8: ҳеҷ маълумот танҳо дар харита
// намемонад.

import React from "react";
import type { Locale } from "@buildhub/i18n";

import { OfficeCard } from "./OfficeCard";
import { OfficeMap } from "./OfficeMap";
import { CONTACT, type Translate } from "./messages";
import type { PublicOffice } from "./types";

export interface OfficesViewProps {
  offices: readonly PublicOffice[];
  t: Translate;
  /**
   * Локал барои харитаи КЛИЕНТӢ (`OfficeMap`).
   *
   * *** ЧАРО ИН ҶО `mapT` НЕСТ ***
   * `OfficesView` серверист, `OfficeMap` клиентӣ. Функсияро аз сервер ба
   * клиент додан мумкин нест — render бо «Functions cannot be passed directly
   * to Client Components» меафтад ва саҳифаҳои `/offices` ва `/contact` бо
   * офиси харитадор 500 медоданд. Бинобар ин ба сарҳади клиент танҳо қимати
   * серияликунонидашаванда мегузарад ва тарҷумон дар ҳамон ҷо сохта мешавад.
   */
  locale: Locale;
  /** `true` — дархост ноком шуд (фарқи он аз «холӣ» барои корбар муҳим аст). */
  failed?: boolean;
  /** Сарлавҳаи бахш; саҳифаи офисҳо онро худаш дорад. */
  heading?: string;
  headingLevel?: "h2" | "h3";
}

export function OfficesView({
  offices,
  t,
  locale,
  failed = false,
  heading,
  headingLevel = "h2",
}: OfficesViewProps) {
  // Хато ва «холӣ» ҲЕҶ ГОҲ як хел нишон дода намешаванд: дар ҳолати аввал
  // корбар бояд такрор кунад, дар дуюм — не.
  if (failed) {
    return (
      <section className="pub-offices pub-offices-error" role="alert">
        <h2>{t(CONTACT.errorTitle)}</h2>
        <p>{t(CONTACT.errorText)}</p>
      </section>
    );
  }

  if (offices.length === 0) {
    return (
      <section className="pub-offices pub-offices-empty">
        <h2>{t(CONTACT.emptyTitle)}</h2>
        <p>{t(CONTACT.emptyText)}</p>
      </section>
    );
  }

  return (
    <section className="pub-offices" aria-label={heading ?? t(CONTACT.officesPageTitle)}>
      {heading ? <h2 className="pub-offices-heading">{heading}</h2> : null}

      <p className="pub-offices-count">
        {t(CONTACT.officesCount)}: <strong>{offices.length}</strong>
      </p>

      <OfficeMap offices={offices} locale={locale} />

      <div className="pub-offices-grid">
        {offices.map((office) => (
          <OfficeCard
            key={office.key}
            office={office}
            t={t}
            headingLevel={heading ? "h3" : headingLevel}
          />
        ))}
      </div>
    </section>
  );
}

export default OfficesView;
