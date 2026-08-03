// Ҳолати боркунии route — ҳамон скелети каталог, то гузариш ҷаҳиш надиҳад.
//
// Ин компонент дар сервер render мешавад ва то `TenantProvider` намерасад,
// бинобар ин матни он аз `translate`-и мустақим меояд. Забон аз сегменти
// URL дастрас нест (loading.tsx params намегирад), пас забони пешфарз
// истифода мешавад — матн танҳо барои хонандаи экран аст.

import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { CatalogSkeleton } from "../../features/apartments/CatalogStates";

import "../../features/apartments/apartments.css";

export default function ApartmentsLoading() {
  return (
    // ДИҚҚАТ: ин ҷо `apt-catalog` НЕСТ. Он синф решаи каталоги ВОҚЕиро
    // нишон медиҳад; такрори он дар скелет дар DOM ду унсури `.apt-catalog`
    // месозад ва ҳар интизории E2E бо «strict mode violation» меафтад.
    <div className="pub-container apt-catalog-loading">
      <CatalogSkeleton count={12} t={(key: string) => translate(DEFAULT_LOCALE, key)} />
    </div>
  );
}
