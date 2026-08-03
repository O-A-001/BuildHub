// Ҳолатҳои саҳифаи ҷустуҷӯ: оғоз, боркунӣ (скелет), холӣ ва хато.
//
// Ҳар ҳолат матни ЛОКАЛИЗАТСИЯШУДА дорад, на spinner-и бе шарҳ: корбар бояд
// фаҳмад, ки чӣ шуд ва қадами навбатӣ чист.

import { SEARCH, searchErrorKey } from "./messages";
import type { Translate } from "./format";
import type { SearchApiError } from "./types";

export function SearchSkeleton({ count, t }: { count: number; t: Translate }) {
  return (
    <div className="search-skeleton" role="status" aria-live="polite">
      <span className="pub-visually-hidden">{t(SEARCH.loading)}</span>
      <ul aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index}>
            <span />
            <span />
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SearchStartState({ t }: { t: Translate }) {
  return (
    <div className="search-placeholder">
      <h2>{t(SEARCH.startTitle)}</h2>
      <p>{t(SEARCH.startText)}</p>
    </div>
  );
}

export function SearchEmptyState({ t, onClear }: { t: Translate; onClear: () => void }) {
  return (
    <div className="search-placeholder">
      <h2>{t(SEARCH.emptyTitle)}</h2>
      <p>{t(SEARCH.emptyText)}</p>
      <button type="button" className="pub-cta" onClick={onClear}>
        {t(SEARCH.clearAll)}
      </button>
    </div>
  );
}

export function SearchErrorState({
  error,
  t,
  onRetry,
}: {
  error: SearchApiError;
  t: Translate;
  onRetry: () => void;
}) {
  return (
    <div className="search-placeholder search-error" role="alert">
      <h2>{t(SEARCH.errorTitle)}</h2>
      <p>{t(searchErrorKey(error.code))}</p>
      <button type="button" className="pub-cta" onClick={onRetry}>
        {t(SEARCH.errorRetry)}
      </button>
    </div>
  );
}
