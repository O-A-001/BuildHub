// Ҳолати боркунии route-и харита.
//
// Ин компонент дар сервер render мешавад ва то `TenantProvider` намерасад,
// бинобар ин матни он аз `translate`-и мустақим меояд. Забон аз сегменти URL
// дастрас нест (`loading.tsx` params намегирад), пас забони пешфарз истифода
// мешавад — матн танҳо барои хонандаи экран аст.

import { DEFAULT_LOCALE, translate } from "@buildhub/i18n";

import { MAP } from "../../features/map/messages";

import "../../features/map/map.css";

export default function MapLoading() {
  return (
    <div className="pub-container pubmap">
      <div className="pubmap-canvas pubmap-canvas-loading" role="status">
        <p>{translate(DEFAULT_LOCALE, MAP.loading)}</p>
      </div>
    </div>
  );
}
