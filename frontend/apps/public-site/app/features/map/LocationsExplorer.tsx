"use client";

// Бахши харита ва ҷойгиршавӣ — компоненти якҷоякунанда.
//
// МЕЪМОРӢ:
//   * Маълумот дар СЕРВЕР гирифта мешавад ва ҳамчун prop меояд — саҳифа бе
//     JS низ пурра хондашаванда аст.
//   * Рӯйхат ҲАМЕША render мешавад, дар ҳарду режим. Ин на ороиш, балки
//     талаби дастрасист (§4): ҳеҷ маълумот танҳо дар харита набошад. Дар
//     режими «харита» рӯйхат панели паҳлуӣ/поёнӣ мешавад, вале аз DOM ҳеҷ
//     гоҳ нест намешавад.
//   * `MapCanvas` бо `import()`-и динамикӣ ТАНҲО дар браузер ва ТАНҲО дар
//     режими «харита» бор мешавад — саҳифаи режими рӯйхат ҳеҷ як байти
//     коди харитаро намегирад.
//
// МАХФИЯТ (§5): ҳеҷ `navigator.geolocation`, ҳеҷ cookie, ҳеҷ нигоҳдории
// ҷойгиршавии корбар ва ҳеҷ дархост ба хидмати картографии беруна. Ягона
// пайванди беруна — истиноди дастии «кушодан дар харитаи беруна», ки корбар
// худаш зер мекунад.

import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";

import { useTenant } from "../../components/TenantProvider";

import { LocationList } from "./LocationList";
import { LocationPreview } from "./LocationPreview";
import { MAP } from "./messages";
import { useCompactViewport } from "./hooks";
import { allLocations, type MapLocation, type PublicLocationsResponse } from "./types";
import type { MapCanvasProps } from "./MapCanvas";

export type LocationsView = "map" | "list";

export interface LocationsExplorerProps {
  /** Маълумоти SSR; `null` — дархост ноком шуд. */
  data: PublicLocationsResponse | null;
  /** Режими оғоз — саҳифа «харита» медиҳад, тест метавонад иваз кунад. */
  initialView?: LocationsView;
  /**
   * Ҷойгузини боркунандаи харита (танҳо барои тест).
   *
   * Дар маҳсулот `import("./MapCanvas")` иҷро мешавад; тест метавонад ҳамон
   * компонентро мустақим диҳад, то ба chunk-и воқеӣ вобаста набошад.
   */
  loadCanvas?: () => Promise<ComponentType<MapCanvasProps>>;
}

// ЭЗОҲ: тағйирёбанда МАҲЗ `canvasModule` аст, на `module`. Дар модулҳое, ки
// webpack ба CommonJS табдил медиҳад, `module` шиносаи банду басти худи
// bundler аст ва азнавнависии он chunk-и динамикиро вайрон мекунад — маҳз
// барои ҳамин `@next/next/no-assign-module-variable` хатои сатҳи error аст.
const defaultLoadCanvas = async (): Promise<ComponentType<MapCanvasProps>> => {
  const canvasModule = await import("./MapCanvas");
  return canvasModule.MapCanvas;
};

export function LocationsExplorer({
  data,
  initialView = "map",
  loadCanvas = defaultLoadCanvas,
}: LocationsExplorerProps) {
  const { locale, prefix, t } = useTenant();
  const [view, setView] = useState<LocationsView>(initialView);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selection, setSelection] = useState<MapLocation[]>([]);
  const [Canvas, setCanvas] = useState<ComponentType<MapCanvasProps> | null>(null);
  const [canvasFailed, setCanvasFailed] = useState(false);
  const compact = useCompactViewport();

  const locations = useMemo(() => (data === null ? [] : allLocations(data)), [data]);

  useEffect(() => {
    if (view !== "map" || Canvas !== null || canvasFailed) return undefined;
    let cancelled = false;
    void loadCanvas().then(
      (component) => {
        if (!cancelled) setCanvas(() => component);
      },
      () => {
        // Chunk бор нашуд (шабака/CSP). Рӯйхат аллакай дар саҳифа ҳаст,
        // бинобар ин корбар ҳеҷ маълумотро гум намекунад — танҳо ошкоро
        // мегӯем, ки харита кушода нашуд.
        if (!cancelled) setCanvasFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [view, Canvas, canvasFailed, loadCanvas]);

  const handleSelect = useCallback((key: string, items: MapLocation[]) => {
    setSelectedKey(key);
    setSelection(items);
  }, []);

  const handleSelectFromList = useCallback(
    (key: string) => {
      const item = locations.find((row) => row.key === key);
      if (item === undefined) return;
      setView("map");
      setSelectedKey(key);
      setSelection([item]);
    },
    [locations],
  );

  const handleClose = useCallback(() => {
    setSelectedKey(null);
    setSelection([]);
  }, []);

  if (data === null) {
    return (
      <section className="pubmap" aria-labelledby="pubmap-heading">
        <div className="pubmap-error" role="alert">
          <h2 id="pubmap-heading">{t(MAP.errorTitle)}</h2>
          <p>{t(MAP.errorText)}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="pubmap" data-view={view}>
      <div className="pubmap-toolbar">
        <p className="pubmap-counts">
          <span>
            {t(MAP.markersProjects)}: <strong>{data.counts.projects}</strong>
          </span>
          <span>
            {t(MAP.markersOffices)}: <strong>{data.counts.offices}</strong>
          </span>
          <span>
            {t(MAP.markersTotal)}: <strong>{data.counts.total}</strong>
          </span>
        </p>
        <div
          className="pubmap-view-toggle"
          role="group"
          aria-label={t(MAP.viewLabel)}
        >
          <button
            type="button"
            aria-pressed={view === "map"}
            onClick={() => setView("map")}
          >
            {t(MAP.viewMap)}
          </button>
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            {t(MAP.viewList)}
          </button>
        </div>
      </div>

      <p id="pubmap-keyboard-hint" className="pubmap-hint">
        {t(MAP.a11yKeyboardHint)}
      </p>

      {view === "map" ? (
        <div className="pubmap-stage">
          {Canvas === null ? (
            <div className="pubmap-canvas pubmap-canvas-loading" role="status">
              <p>{canvasFailed ? t(MAP.errorText) : t(MAP.loading)}</p>
            </div>
          ) : (
            <Canvas
              locations={locations}
              t={t}
              selectedKey={selectedKey}
              onSelect={handleSelect}
            />
          )}
          {selection.length > 0 ? (
            <LocationPreview
              items={selection}
              locale={locale}
              prefix={prefix}
              t={t}
              onClose={handleClose}
              modal={compact}
            />
          ) : null}
        </div>
      ) : null}

      <p className="pubmap-disclaimer">{t(MAP.disclaimer)}</p>

      <div className="pubmap-list-panel">
        <h2 className="pubmap-list-title">{t(MAP.markersTitle)}</h2>
        <LocationList
          locations={locations}
          locale={locale}
          prefix={prefix}
          t={t}
          selectedKey={selectedKey}
          onSelect={handleSelectFromList}
        />
      </div>
    </section>
  );
}
