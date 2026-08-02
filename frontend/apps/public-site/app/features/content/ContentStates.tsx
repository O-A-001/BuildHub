// Ҳолатҳои рӯйхати мазмун: боркунӣ, холӣ ва хато.
//
// Ҳар се ҳолат матни ЛОКАЛИЗАТСИЯШУДА доранд — spinner-и бе шарҳ ҳеҷ гоҳ.

import type { Translate } from "./format";
import { CNT } from "./messages";

export function ContentSkeleton({ count, t }: { count: number; t: Translate }) {
  return (
    <div className="cnt-skeleton" role="status" aria-live="polite">
      <span className="pub-visually-hidden">{t(CNT.loading)}</span>
      <ul className="cnt-grid" aria-hidden="true">
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="cnt-grid-item">
            <div className="cnt-card cnt-card-skeleton">
              <div className="cnt-card-media" />
              <div className="cnt-card-body">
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

export function ContentEmptyState({ t }: { t: Translate }) {
  return (
    <div className="cnt-empty">
      <h2>{t(CNT.emptyTitle)}</h2>
      <p>{t(CNT.emptyText)}</p>
    </div>
  );
}

export function ContentErrorState({ t }: { t: Translate }) {
  return (
    <div className="cnt-error" role="alert">
      <h2>{t(CNT.errorTitle)}</h2>
      <p>{t(CNT.errorText)}</p>
    </div>
  );
}
