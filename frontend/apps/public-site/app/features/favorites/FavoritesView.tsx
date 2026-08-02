"use client";

// Саҳифаи дилхоҳҳо — қисми клиентӣ.
//
// ЧАРО ПУРРА КЛИЕНТӢ: манбаи ҳақиқат `localStorage`-и БРАУЗЕР аст; сервер
// намедонад, ки корбар чиро интихоб кардааст. SSR-и ин рӯйхат ҳамеша холӣ
// мебуд ва баъд дар браузер иваз мешуд (ҷаҳиши тарҳ), бинобар ин саҳифа аз
// аввал ҳолати «бор шуда истодааст»-ро нишон медиҳад.
//
// ТОЗАКУНИИ ХУДКОР: рӯйхат ҳангоми боркунӣ бо API-и оммавии каталог тафтиш
// мешавад. Квартираи нашрнашуда/нестшуда хомӯшона хориҷ мешавад ва корбар
// қайди МУЛОИМ мебинад (`role="status"`) — на хатои сурх.

import Link from "next/link";

import { useTenant } from "../../components/TenantProvider";
import { CompareButton } from "../compare/CompareButton";

import type { CatalogPageFetcher } from "./api";
import { FavoriteCard } from "./FavoriteCard";
import { selectionErrorKey } from "./format";
import { FAV } from "./messages";
import { COMPARE_MIN, useCompare, useFavorites, useSelectionHydration } from "./useSelection";

export interface FavoritesViewProps {
  /** Оё саҳифаи тафсилот вуҷуд дорад (Phase 4.6)? */
  detailEnabled?: boolean;
  /** Оё feature-и муқоиса фаъол аст (аз bootstrap)? */
  compareEnabled?: boolean;
  /** Тазриқи дархост — дар тест иваз мешавад. */
  fetcher?: CatalogPageFetcher;
}

export function FavoritesView({
  detailEnabled = false,
  compareEnabled = true,
  fetcher,
}: FavoritesViewProps) {
  const { locale, prefix, t } = useTenant();
  const favorites = useFavorites();
  const compare = useCompare();
  const hydration = useSelectionHydration({
    ids: favorites.ids,
    selection: favorites,
    ...(fetcher ? { fetcher } : {}),
  });

  const catalogHref = `${prefix}/${locale}/apartments`;
  const compareHref = `${prefix}/${locale}/compare`;
  const empty = favorites.count === 0;

  return (
    <section className="fav-page" aria-labelledby="fav-heading">
      <header className="fav-page-heading">
        <h1 id="fav-heading">{t(FAV.title)}</h1>
        <p>{t(FAV.subtitle)}</p>
      </header>

      {/* Ҳар паём тавассути ЯГОНА минтақаи `role="status"` мегузарад, то
          хонандаи экран онҳоро пай дар пай эълон кунад ва фокус наҷаҳад. */}
      <div className="fav-notices" role="status" aria-label={t(FAV.statusRegion)}>
        {favorites.persistent ? null : <p className="fav-notice">{t(FAV.noticeVolatile)}</p>}
        {hydration.removed.length > 0 ? (
          <p className="fav-notice">{t(FAV.noticeRemoved)}</p>
        ) : null}
        {hydration.loading ? <p className="fav-notice">{t(FAV.loading)}</p> : null}
      </div>

      {empty ? (
        <div className="fav-empty">
          <h2>{t(FAV.emptyTitle)}</h2>
          <p>{t(FAV.emptyText)}</p>
          <Link className="pub-cta" href={catalogHref}>
            {t(FAV.emptyCta)}
          </Link>
        </div>
      ) : (
        <>
          <div className="fav-toolbar">
            <p className="fav-count">
              {t(FAV.count)}: <strong>{favorites.count}</strong>
            </p>
            {compareEnabled && compare.count >= COMPARE_MIN ? (
              <Link className="pub-cta" href={compareHref}>
                {t(FAV.compareOpen)}
              </Link>
            ) : null}
            <button type="button" className="fav-clear" onClick={() => favorites.clear()}>
              {t(FAV.clearAll)}
            </button>
          </div>

          {hydration.error !== null ? (
            <div className="fav-error">
              <h2>{t(FAV.errorTitle)}</h2>
              <p>{t(selectionErrorKey(hydration.error.code))}</p>
              <button type="button" className="pub-cta" onClick={hydration.reload}>
                {t(FAV.errorRetry)}
              </button>
            </div>
          ) : null}

          <ul className="fav-list" aria-label={t(FAV.listLabel)}>
            {hydration.items.map((card) => (
              <li key={card.slug}>
                <FavoriteCard
                  card={card}
                  locale={locale}
                  prefix={prefix}
                  t={t}
                  detailEnabled={detailEnabled}
                  compareEnabled={compareEnabled}
                />
              </li>
            ))}
          </ul>

          {/* Тугмаи муқоисаи умумӣ дар поён — то корбар аз рӯйхат берун
              наравад, вақте ҳанӯз камтар аз ду банд интихоб кардааст. */}
          {compareEnabled && compare.count > 0 && compare.count < COMPARE_MIN ? (
            <p className="fav-compare-hint">{t(FAV.compareMin)}</p>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Тугмаи муқоиса аз ин ҷо низ содир мешавад — барои васлкунии осон. */
export { CompareButton };
