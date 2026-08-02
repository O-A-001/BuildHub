"use client";

// Ҷадвали муқоиса.
//
// ТАРҲ: квартираҳо СУТУН, хосиятҳо САТР. Барои 2–4 объект ва ~16 хосият ин
// намуд камтарин скролли уфуқиро талаб мекунад ва сутунҳоро паҳлӯи ҳам нигоҳ
// медорад (маҳз ҳамин чиз муқоисаро имконпазир мекунад).
//
// ДАСТРАСӢ:
//   * ҷадвали ҲАҚИҚИИ `<table>` бо `<caption>`, `scope="col"` барои квартира
//     ва `scope="row"` барои хосият — хонандаи экран ҳар катакро бо ду
//     сарлавҳааш эълон мекунад;
//   * сарлавҳаҳо ЧАСПАКанд (`position: sticky`) — ҳангоми скролл маълум
//     мемонад, ки катак ба кадом квартира тааллуқ дорад;
//   * лифофаи скролл `role="region"` + `tabindex=0` + `aria-label` дорад:
//     минтақаи скроллшаванда бояд аз КЛАВИАТУРА низ скролл шавад;
//   * скролли уфуқӣ ТАНҲО дар дохили лифофа аст — `body` ҳеҷ гоҳ уфуқӣ
//     намескроллад.

import type { CompareRow } from "./rows";
import type { PublicApartmentCard } from "../favorites/types";
import { cardHeading, type Translate } from "../favorites/format";
import { FAV } from "../favorites/messages";

export interface CompareTableProps {
  cards: readonly PublicApartmentCard[];
  rows: readonly CompareRow[];
  t: Translate;
  /** Хориҷ кардани як квартира аз муқоиса. */
  onRemove: (id: string) => void;
}

export function CompareTable({ cards, rows, t, onRemove }: CompareTableProps) {
  const noValue = t(FAV.compareNoValue);

  return (
    <div
      className="cmp-scroll"
      role="region"
      aria-label={t(FAV.compareTable)}
      tabIndex={0}
    >
      <table className="cmp-table">
        <caption className="pub-visually-hidden">{t(FAV.compareTable)}</caption>
        <thead>
          <tr>
            <th scope="col" className="cmp-corner">
              {t(FAV.rowApartment)}
            </th>
            {cards.map((card) => {
              const heading = cardHeading(card);
              return (
                <th scope="col" key={card.slug} className="cmp-head">
                  <span className="cmp-head-title">{heading}</span>
                  <button
                    type="button"
                    className="cmp-remove"
                    onClick={() => onRemove(card.slug)}
                  >
                    <span aria-hidden="true">✕</span>
                    <span className="pub-visually-hidden">
                      {t(FAV.compareRemove)} — {heading}
                    </span>
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="cmp-row-head">
                {t(row.labelKey)}
              </th>
              {row.values.map((value, index) => {
                const card = cards[index];
                const cellKey = `${row.key}-${card ? card.slug : index}`;
                if (value.length === 0) {
                  return (
                    <td key={cellKey} className="cmp-cell cmp-cell-empty">
                      {noValue}
                    </td>
                  );
                }
                return (
                  <td key={cellKey} className="cmp-cell">
                    {row.kind === "list" ? (
                      <ul className="cmp-cell-list">
                        {value.map((text) => (
                          <li key={text}>{text}</li>
                        ))}
                      </ul>
                    ) : (
                      value[0]
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
