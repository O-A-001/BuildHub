// Экрани «сайт дастнорас»: tenant ёфт нашуд, сайт нашр нашудааст ё хомӯш
// карда шудааст. Backend ҳамаи ин ҳолатҳоро 404 бармегардонад; барои корбари
// беруна фарқашон аҳамият надорад.
//
// Компонент қасдан БЕ контекст кор мекунад (bootstrap вуҷуд надорад!) —
// забонро ҳамчун prop мегирад ва бевосита тарҷума мекунад.

import React from "react";
import { translate, type Locale } from "@buildhub/i18n";

export function SiteUnavailable({ locale }: { locale: Locale }): React.ReactElement {
  return (
    <div className="pub-status-page">
      <div>
        <h1>{translate(locale, "public.errors.unavailable.title")}</h1>
        <p>{translate(locale, "public.errors.unavailable.text")}</p>
      </div>
    </div>
  );
}
