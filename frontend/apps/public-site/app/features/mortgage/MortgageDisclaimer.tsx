// Огоҳии ҲАТМӢ (§4-и супориш).
//
// Матн ҳамеша аз i18n меояд ва дар ҳар се забон мавҷуд аст. Блок ҳеҷ гоҳ
// ихтиёрӣ нест ва prop-и «хомӯш кардан» надорад: ҳисоб тахминист ва бе ин
// огоҳӣ саҳифаи оммавӣ метавонист ҳамчун пешниҳоди бонк фаҳмида шавад.
//
// `role="note"` — на `alert`: матн статикист ва набояд хонандаи экранро аз
// ҷои кориаш канда гирад.

import React from "react";

import type { Translate } from "./i18n";
import { MTG } from "./messages";

export function MortgageDisclaimer({ t }: { t: Translate }) {
  return (
    <aside className="mtg-disclaimer" role="note" data-mortgage-disclaimer="true">
      <h2>{t(MTG.disclaimerTitle)}</h2>
      <p>{t(MTG.disclaimerText)}</p>
    </aside>
  );
}
