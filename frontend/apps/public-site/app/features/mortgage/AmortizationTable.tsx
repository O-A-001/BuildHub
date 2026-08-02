// Пешнамоиши ҷадвали амортизатсия.
//
// Пешфарз ТАНҲО дувоздаҳ моҳи аввал нишон дода мешавад: 360 сатр дар мобил
// саҳифаро ба скролли беохир мубаддал мекунад ва ҳеҷ кас онро намехонад.
// Тугмаи «ҳамаи моҳҳо» ҷадвалро пурра мекушояд — маълумот пинҳон намемонад,
// танҳо аз аввал бор карда намешавад.
//
// Ҷадвал сарлавҳаҳои воқеии `<th scope="col">` дорад ва дар ҳолати танг
// ДОХИЛИ худ скролл мешавад (`.mtg-table-scroll`), то `body` ҳеҷ гоҳ скролли
// уфуқӣ нагирад.

"use client";

import React, { useState } from "react";
import type { Locale } from "@buildhub/i18n";

import { money } from "./format";
import type { Translate } from "./i18n";
import { MTG } from "./messages";
import type { MortgageScheduleRow } from "./types";

/** Шумораи сатрҳои пешнамоиш. */
export const SCHEDULE_PREVIEW_ROWS = 12;

export interface AmortizationTableProps {
  rows: MortgageScheduleRow[];
  currency: string;
  locale: Locale;
  t: Translate;
}

export function AmortizationTable({ rows, currency, locale, t }: AmortizationTableProps) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = rows.length > SCHEDULE_PREVIEW_ROWS;
  const visible = expanded || !collapsible ? rows : rows.slice(0, SCHEDULE_PREVIEW_ROWS);
  const lastMonth = rows.length === 0 ? 0 : (rows[rows.length - 1]?.month ?? 0);

  if (rows.length === 0) {
    return (
      <section className="mtg-schedule" aria-label={t(MTG.a11ySchedule)}>
        <h3>{t(MTG.scheduleTitle)}</h3>
        <p className="mtg-note">{t(MTG.scheduleEmpty)}</p>
      </section>
    );
  }

  return (
    <section className="mtg-schedule" aria-label={t(MTG.a11ySchedule)}>
      <h3>{t(MTG.scheduleTitle)}</h3>
      {collapsible && !expanded ? <p className="mtg-hint">{t(MTG.scheduleHint)}</p> : null}

      <div className="mtg-table-scroll">
        <table className="mtg-table">
          <thead>
            <tr>
              <th scope="col">{t(MTG.scheduleMonth)}</th>
              <th scope="col">{t(MTG.schedulePayment)}</th>
              <th scope="col">{t(MTG.scheduleInterest)}</th>
              <th scope="col">{t(MTG.schedulePrincipal)}</th>
              <th scope="col">{t(MTG.scheduleBalance)}</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.month} data-final={row.month === lastMonth ? "true" : undefined}>
                <th scope="row">
                  {row.month}
                  {row.month === lastMonth ? (
                    <span className="pub-visually-hidden"> {t(MTG.scheduleFinal)}</span>
                  ) : null}
                </th>
                <td>{money(locale, row.payment, currency)}</td>
                <td>{money(locale, row.interest, currency)}</td>
                <td>{money(locale, row.principal, currency)}</td>
                <td>{money(locale, row.balance, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {collapsible ? (
        <button
          type="button"
          className="mtg-button"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? t(MTG.scheduleShowLess) : t(MTG.scheduleShowMore)}
        </button>
      ) : null}
    </section>
  );
}
