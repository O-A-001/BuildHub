"use client";

// Худи харита — ЯГОНА модуле, ки бо `import()`-и динамикӣ бор мешавад.
//
// ЧАРО ФАЙЛИ ҶУДОГОНА: `LocationsExplorer` онро танҳо дар режими «харита» ва
// танҳо дар браузер ворид мекунад. Ҳамин тавр саҳифаҳои бе харита (ва худи
// ҳамин саҳифа дар режими рӯйхат) ҳеҷ як байти ин код намегиранд, ва дар
// сервер он умуман иҷро намешавад.
//
// ЧАРО МАРКЕРҲО HTML-и МУТЛАҚ, НА `<circle>`-и SVG: тугмаи HTML фокуси
// табиӣ, `aria-label`, `:focus-visible` ва навигатсияи клавиатурии бе ҳилла
// медиҳад. SVG ин ҷо ТАНҲО заминаи ороишист (`aria-hidden`) — тӯр ва миқёс.
//
// НАВИГАТСИЯИ КЛАВИАТУРӢ: маркерҳо як гурӯҳи ягона бо тартиби устувор
// мебошанд; тирчаҳо фокусро байни онҳо давр мезанонанд, `Home`/`End` ба
// аввал/охир мебарад. Ин ба он илова мешавад, ки Tab низ кор мекунад.
//
// МАХФИЯТ: ҳеҷ `navigator.geolocation`, ҳеҷ дархост ба хидмати беруна, ҳеҷ
// нигоҳдории ҷойгиршавии корбар. Ҳамаи координатҳо аз ҳамон payload меоянд,
// ки сервер дод.

import { useCallback, useMemo, useRef, type KeyboardEvent } from "react";

import { boundsOf, clusterLocations, fitBounds, project } from "./geo";
import { clusterLabel, markerLabel } from "./format";
import { MAP, type Translate } from "./messages";
import type { MapBounds, MapLocation } from "./types";

export interface MapCanvasProps {
  locations: readonly MapLocation[];
  t: Translate;
  /** Калиди маркер/кластери интихобшуда. */
  selectedKey: string | null;
  /** Интихоби кластер — рӯйхати пурраи аъзоёни он бармегардад. */
  onSelect: (key: string, items: MapLocation[]) => void;
}

/** Хатҳои тӯр (фоиз) — танҳо ҳисси миқёс медиҳанд, ҳеҷ маънои ҷуғрофӣ. */
const GRID_LINES = [20, 40, 60, 80];

export function MapCanvas({ locations, t, selectedKey, onSelect }: MapCanvasProps) {
  const listRef = useRef<HTMLDivElement | null>(null);

  const bounds: MapBounds | null = useMemo(() => {
    const raw = boundsOf(locations);
    return raw === null ? null : fitBounds(raw);
  }, [locations]);

  const clusters = useMemo(
    () => (bounds === null ? [] : clusterLocations(locations, bounds)),
    [locations, bounds],
  );

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = [
      ...(listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-marker]") ?? []),
    ];
    if (buttons.length === 0) return;
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    let next: number;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      next = current < 0 ? 0 : (current + 1) % buttons.length;
    } else {
      next = current <= 0 ? buttons.length - 1 : current - 1;
    }
    event.preventDefault();
    buttons[next]?.focus();
  }, []);

  if (bounds === null) {
    return (
      <div className="pubmap-canvas pubmap-canvas-empty" role="status">
        <p>{t(MAP.emptyTitle)}</p>
      </div>
    );
  }

  return (
    <div
      className="pubmap-canvas"
      role="group"
      aria-label={t(MAP.a11yMap)}
      aria-describedby="pubmap-keyboard-hint"
      onKeyDown={handleKeyDown}
      ref={listRef}
    >
      {/* Замина — ороишӣ; ҳеҷ маълумот дар он нест, бинобар ин аз дарахти
          дастрасӣ пурра хориҷ карда мешавад. */}
      <svg
        className="pubmap-grid"
        viewBox="0 0 160 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
        {GRID_LINES.map((value) => (
          <line key={`v${value}`} x1={value * 1.6} y1="0" x2={value * 1.6} y2="100" />
        ))}
        {GRID_LINES.map((value) => (
          <line key={`h${value}`} x1="0" y1={value} x2="160" y2={value} />
        ))}
      </svg>

      {clusters.map((cluster) => {
        const first = cluster.items[0]!;
        const count = cluster.items.length;
        const selected =
          selectedKey !== null && cluster.items.some((item) => item.key === selectedKey);
        const position = cluster.items.length === 1 ? project(first, bounds) : cluster.position;
        return (
          <button
            key={cluster.key}
            type="button"
            data-marker={cluster.key}
            data-kind={count > 1 ? "cluster" : first.kind}
            data-selected={selected ? "true" : undefined}
            className="pubmap-marker"
            style={{ left: `${position.x}%`, top: `${position.y}%` }}
            aria-pressed={selected}
            aria-label={count > 1 ? clusterLabel(count, t) : markerLabel(first, t)}
            onClick={() => onSelect(cluster.key, [...cluster.items])}
          >
            <span className="pubmap-marker-dot" aria-hidden="true">
              {count > 1 ? count : null}
            </span>
            {/* Номи маркер барои чашм; хонандаи экран онро аллакай дар
                `aria-label` шунидааст, бинобар ин такрор пинҳон мешавад. */}
            <span className="pubmap-marker-name" aria-hidden="true">
              {count > 1 ? t(MAP.cluster) : first.title}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default MapCanvas;
