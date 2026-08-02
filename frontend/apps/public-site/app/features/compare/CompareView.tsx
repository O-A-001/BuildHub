"use client";

// Саҳифаи муқоиса — қисми клиентӣ.
//
// ҲОЛАТ: манбаи асосӣ `localStorage` аст, вале агар URL параметри `?ids=`
// дошта бошад, ҲАМОН рӯйхат барқарор мешавад (пайванди мубодилашаванда).
// Барқарорсозӣ БОРИ ЯК барои ҳар қимати параметр иҷро мешавад — вагарна
// корбар сатреро хориҷ мекард ва effect онро фавран бармегардонд.

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

import { useTenant } from "../../components/TenantProvider";
import type { CatalogPageFetcher } from "../favorites/api";
import { selectionErrorKey } from "../favorites/format";
import { FAV } from "../favorites/messages";
import {
  COMPARE_LIMIT,
  COMPARE_MIN,
  useCompare,
  useSelectionHydration,
} from "../favorites/useSelection";

import { CompareTable } from "./CompareTable";
import { buildCompareRows } from "./rows";
import { COMPARE_IDS_PARAM, buildCompareShareUrl, parseCompareIds } from "./share";

export interface CompareViewProps {
  fetcher?: CatalogPageFetcher;
  /** Ҳолати нусхабардорӣ — дар тест иваз мешавад. */
  copyText?: (text: string) => Promise<void>;
}

async function defaultCopy(text: string): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.clipboard) {
    throw new Error("clipboard unavailable");
  }
  await navigator.clipboard.writeText(text);
}

export function CompareView({ fetcher, copyText = defaultCopy }: CompareViewProps) {
  const { locale, prefix, t } = useTenant();
  const compare = useCompare();
  const searchParams = useSearchParams();
  const rawIds = searchParams.get(COMPARE_IDS_PARAM);

  // Барқарорсозӣ аз URL: як маротиба барои ҳар қимати параметр.
  const appliedRef = useRef<string | null>(null);
  const replaceRef = useRef(compare.replace);
  replaceRef.current = compare.replace;
  useEffect(() => {
    if (rawIds === null) return;
    if (appliedRef.current === rawIds) return;
    appliedRef.current = rawIds;
    const parsed = parseCompareIds(rawIds, COMPARE_LIMIT);
    if (parsed.length > 0) replaceRef.current(parsed);
  }, [rawIds]);

  const hydration = useSelectionHydration({
    ids: compare.ids,
    selection: compare,
    ...(fetcher ? { fetcher } : {}),
  });

  const rows = useMemo(
    () => buildCompareRows(hydration.items, locale, t),
    [hydration.items, locale, t],
  );

  // Origin танҳо дар браузер маълум аст; дар render-и аввал холӣ мемонад, то
  // SSR ва hydration ихтилоф накунанд.
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    if (typeof window !== "undefined") setOrigin(window.location.origin);
  }, []);

  const shareUrl = useMemo(
    () => buildCompareShareUrl({ origin, prefix, locale, ids: compare.ids }),
    [origin, prefix, locale, compare.ids],
  );

  const [copyNotice, setCopyNotice] = useState("");
  const onCopy = useCallback(() => {
    void copyText(shareUrl).then(
      () => setCopyNotice(t(FAV.compareShareCopied)),
      () => setCopyNotice(t(FAV.compareShareFailed)),
    );
  }, [copyText, shareUrl, t]);

  const catalogHref = `${prefix}/${locale}/apartments`;
  const empty = compare.count === 0;

  return (
    <section className="cmp-page" aria-labelledby="cmp-heading">
      <header className="cmp-page-heading">
        <h1 id="cmp-heading">{t(FAV.compareTitle)}</h1>
        <p>{t(FAV.compareSubtitle)}</p>
      </header>

      <div className="cmp-notices" role="status" aria-label={t(FAV.statusRegion)}>
        {compare.persistent ? null : <p className="cmp-notice">{t(FAV.noticeVolatile)}</p>}
        {hydration.removed.length > 0 ? (
          <p className="cmp-notice">{t(FAV.noticeRemoved)}</p>
        ) : null}
        {hydration.loading ? <p className="cmp-notice">{t(FAV.loading)}</p> : null}
        {copyNotice === "" ? null : <p className="cmp-notice">{copyNotice}</p>}
      </div>

      {empty ? (
        <div className="cmp-empty">
          <h2>{t(FAV.compareEmptyTitle)}</h2>
          <p>{t(FAV.compareEmptyText)}</p>
          <Link className="pub-cta" href={catalogHref}>
            {t(FAV.emptyCta)}
          </Link>
        </div>
      ) : (
        <>
          <div className="cmp-toolbar">
            <p className="cmp-count">
              {t(FAV.count)}: <strong>{compare.count}</strong>
            </p>
            <button type="button" className="cmp-clear" onClick={() => compare.clear()}>
              {t(FAV.compareClearAll)}
            </button>
          </div>

          {compare.count < COMPARE_MIN ? <p className="cmp-hint">{t(FAV.compareMin)}</p> : null}

          {hydration.error !== null ? (
            <div className="cmp-error">
              <h2>{t(FAV.errorTitle)}</h2>
              <p>{t(selectionErrorKey(hydration.error.code))}</p>
              <button type="button" className="pub-cta" onClick={hydration.reload}>
                {t(FAV.errorRetry)}
              </button>
            </div>
          ) : null}

          {hydration.items.length > 0 ? (
            <>
              <p className="cmp-scroll-hint">{t(FAV.compareScrollHint)}</p>
              <CompareTable
                cards={hydration.items}
                rows={rows}
                t={t}
                onRemove={(id) => compare.remove(id)}
              />
            </>
          ) : null}

          <div className="cmp-share">
            <label className="cmp-share-label" htmlFor="cmp-share-url">
              {t(FAV.compareShareLabel)}
            </label>
            <div className="cmp-share-row">
              <input id="cmp-share-url" type="text" readOnly value={shareUrl} />
              <button type="button" className="pub-cta" onClick={onCopy}>
                {t(FAV.compareShareCopy)}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
