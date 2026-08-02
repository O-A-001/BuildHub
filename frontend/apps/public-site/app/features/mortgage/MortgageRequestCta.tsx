// Блоки «дархости ипотека».
//
// ҚАРОР (§6-и супориш): endpoint-и ОММАВИИ lead ҳанӯз вуҷуд надорад —
// онро agent-и Phase 4.9 месозад. Формаи фиристодан бе endpoint ду роҳ
// медод: тугмаи шикаста ё компоненти ҳеҷ гоҳ иҷронашаванда (коди мурда,
// қоидаи 3-и супориш). Ҳарду қобили қабул нестанд.
//
// Бинобар ин ин ҷо CTA-и КОРКУНАНДА ҳаст: истинод ба саҳифаи мавҷудаи
// «Тамос» (route-и ҳамеша фаъол, `lib/navigation.ts: ALWAYS_ON_ROUTES`).
// Ҳеҷ истиноди шикаста, ҳеҷ ваъдаи бардурӯғ.
//
// Вақте `POST /api/public/v1/leads/` пайдо шавад, ин файл ба форма иваз
// мешавад (`source=mortgage`) — саҳифа ва калкулятор бетағйир мемонанд.

import React from "react";
import Link from "next/link";

import type { Translate } from "./i18n";
import { MTG } from "./messages";

export interface MortgageRequestCtaProps {
  /** Роҳи саҳифаи тамос бо префикси tenant ва locale. */
  contactHref: string;
  t: Translate;
}

export function MortgageRequestCta({ contactHref, t }: MortgageRequestCtaProps) {
  return (
    <section className="mtg-request" aria-labelledby="mtg-request-title">
      <h2 id="mtg-request-title">{t(MTG.requestTitle)}</h2>
      <p>{t(MTG.requestText)}</p>
      <Link className="mtg-button mtg-button-primary" href={contactHref}>
        {t(MTG.requestCta)}
      </Link>
    </section>
  );
}
