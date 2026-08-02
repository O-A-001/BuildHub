"use client";

// Гузариши «тӯр / рӯйхат».
//
// Ду тугмаи оддӣ бо `aria-pressed` — на `role="radiogroup"`: ин интихоби
// намуди намоиш аст, на маълумоти форма, ва тугма барои хонандаи экран
// фаҳмотар аст.

import { APT } from "./messages";
import { APARTMENT_VIEWS, type ApartmentView } from "./types";
import type { Translate } from "./format";

export interface ViewToggleProps {
  view: ApartmentView;
  t: Translate;
  onChange: (view: ApartmentView) => void;
}

export function ViewToggle({ view, t, onChange }: ViewToggleProps) {
  return (
    <div className="apt-view-toggle" role="group" aria-label={t(APT.viewLabel)}>
      {APARTMENT_VIEWS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={view === value}
          data-view={value}
          onClick={() => onChange(value)}
        >
          {t(`public.apartments.view.${value}`)}
        </button>
      ))}
    </div>
  );
}
