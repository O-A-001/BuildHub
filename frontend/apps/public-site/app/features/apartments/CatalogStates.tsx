// Ҳолатҳои каталог: боркунӣ (скелет), холӣ ва хато.
//
// Скелет ҲАМОН шумораи кортҳо ва ҲАМОН баландиро ишғол мекунад, ки натиҷаи
// воқеӣ — бинобар ин ҳангоми расидани маълумот саҳифа ҷаҳиш намекунад
// (layout shift = 0).

import { APT, apartmentErrorKey } from "./messages";
import type { Translate } from "./format";
import type { ApartmentApiError } from "./types";

export function CatalogSkeleton({ count, t }: { count: number; t: Translate }) {
  return (
    <div className="apt-skeleton" role="status" aria-live="polite">
      <span className="pub-visually-hidden">{t(APT.loading)}</span>
      <ul className="apt-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="apt-grid-item">
            <div className="apt-card apt-card-skeleton">
              <div className="apt-card-media" />
              <div className="apt-card-body">
                <span />
                <span />
                <span />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EmptyState({ t, onClear }: { t: Translate; onClear: () => void }) {
  return (
    <div className="apt-empty">
      <h2>{t(APT.emptyTitle)}</h2>
      <p>{t(APT.emptyText)}</p>
      <button type="button" className="pub-cta" onClick={onClear}>
        {t(APT.clearAll)}
      </button>
    </div>
  );
}

export function ErrorState({
  error,
  t,
  onRetry,
}: {
  error: ApartmentApiError;
  t: Translate;
  onRetry: () => void;
}) {
  return (
    <div className="apt-error" role="alert">
      <h2>{t(APT.errorTitle)}</h2>
      <p>{t(apartmentErrorKey(error.code))}</p>
      <button type="button" className="pub-cta" onClick={onRetry}>
        {t(APT.errorRetry)}
      </button>
    </div>
  );
}
