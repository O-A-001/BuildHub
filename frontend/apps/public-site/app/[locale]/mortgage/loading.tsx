// Ҳолати боркунии route-и калкулятор.
//
// `loading.tsx` параметрҳоро намегирад, бинобар ин забони сегменти URL ин ҷо
// дастрас нест ва матн бо забони пешфарз меояд — ҳамон қарори
// `[locale]/apartments/loading.tsx`. Матн танҳо барои хонандаи экран аст:
// худи скелет мазмун надорад ва `aria-hidden` мешавад.

import { DEFAULT_LOCALE } from "@buildhub/i18n";

import { MTG, mortgageTranslator } from "../../features/mortgage";

import "../../features/mortgage/mortgage.css";

export default function MortgageLoading() {
  const t = mortgageTranslator(DEFAULT_LOCALE);
  return (
    <div className="pub-container mtg-layout" aria-busy="true">
      <p className="pub-visually-hidden">{t(MTG.pageTitle)}</p>
      <div className="mtg-panel" aria-hidden="true" style={{ minHeight: "24rem" }} />
      <div className="mtg-panel" aria-hidden="true" style={{ minHeight: "24rem" }} />
    </div>
  );
}
