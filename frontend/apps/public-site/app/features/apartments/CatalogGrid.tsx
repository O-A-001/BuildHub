import type { Locale } from "@buildhub/i18n";

import { ApartmentCard } from "./ApartmentCard";
import type { Translate } from "./format";
import type { ApartmentCatalogItem } from "./types";

export interface CatalogGridProps {
  items: ApartmentCatalogItem[];
  locale: Locale;
  prefix: string;
  t: Translate;
  detailEnabled?: boolean;
  /** Матни дастрасии рӯйхат (`aria-label`). */
  label: string;
}

/**
 * Тӯри кортҳо: 4/2/1 сутун (desktop/tablet/mobile) аз рӯи CSS.
 *
 * Баландии корт дар CSS устувор аст (`grid-template-rows` + таносуби собити
 * медиа), бинобар ин ҳангоми боркунии тасвирҳо тарҳ ҷаҳиш намекунад.
 */
export function CatalogGrid({
  items,
  locale,
  prefix,
  t,
  detailEnabled = false,
  label,
}: CatalogGridProps) {
  return (
    <ul className="apt-grid" aria-label={label}>
      {items.map((item) => (
        <li key={item.public_id} className="apt-grid-item">
          <ApartmentCard
            item={item}
            locale={locale}
            prefix={prefix}
            t={t}
            detailEnabled={detailEnabled}
          />
        </li>
      ))}
    </ul>
  );
}
