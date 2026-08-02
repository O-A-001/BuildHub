"use client";

// Нақшаи квартира бо zoom-и ДАСТРАС.
//
// ЧАРО ТУГМА, НА ТАНҲО `pinch`/`wheel`: zoom-и танҳо бо ишора барои корбари
// клавиатура ва барои screen reader умуман вуҷуд надорад. Ин ҷо zoom ҳолати
// ошкорои компонент аст, ҳар қадам тугмаи воқеӣ дорад ва қимати ҷорӣ
// тавассути `aria-valuenow` эълон мешавад.
//
// Расм ҳангоми zoom дар зарфи скроллшаванда мемонад (`overflow: auto`), яъне
// саҳифа худаш ҳеҷ гоҳ уфуқӣ намеғелад — ҳамон қоидаи умумии layout.

import { useId, useState } from "react";

import { translate, type Locale } from "@buildhub/i18n";

import { APD } from "./messages";
import type { ApartmentFloorPlan } from "./types";

export interface FloorPlanProps {
  plan: ApartmentFloorPlan;
  title: string;
  /**
   * Локали ҷорӣ — ягона қимате, ки аз сарҳади сервер→клиент мегузарад.
   *
   * *** ЧАРО ИН ҶО `t` НЕСТ ***
   * Ин компонент клиентист, вале `ApartmentDetail` серверист. Функсия
   * серияликунонида намешавад: `t` ҳамчун prop render-и RSC-ро бо «Functions
   * cannot be passed directly to Client Components» мешикаст ва ин бахш
   * хомӯшона аз саҳифаи тафсилот меафтод.
   */
  locale: Locale;
}

const ZOOM_MIN = 1;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.5;

/** Қимат ба доираи иҷозатдодашуда — ҳимоя аз ҷамъи каср. */
function clamp(value: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(value * 10) / 10));
}

export function FloorPlan({ plan, title, locale }: FloorPlanProps) {
  // Тарҷумон дар ҳамин ҷо сохта мешавад — ниг. эзоҳи `locale` дар props.
  const t = (key: string) => translate(locale, key);
  const [zoom, setZoom] = useState(ZOOM_MIN);
  const titleId = useId();

  if (!plan.available || !plan.url) {
    return (
      <section className="apd-plan apd-plan-empty" aria-labelledby={titleId}>
        <h2 id={titleId} className="apd-section-title">
          {t(APD.planTitle)}
        </h2>
        <p>{t(APD.planEmpty)}</p>
      </section>
    );
  }

  return (
    <section className="apd-plan" aria-labelledby={titleId}>
      <h2 id={titleId} className="apd-section-title">
        {t(APD.planTitle)}
      </h2>
      <p className="apd-plan-hint">{t(APD.planHint)}</p>
      <div className="apd-plan-controls">
        <button
          type="button"
          onClick={() => setZoom((value) => clamp(value - ZOOM_STEP))}
          disabled={zoom <= ZOOM_MIN}
        >
          {t(APD.planZoomOut)}
        </button>
        <button
          type="button"
          onClick={() => setZoom((value) => clamp(value + ZOOM_STEP))}
          disabled={zoom >= ZOOM_MAX}
        >
          {t(APD.planZoomIn)}
        </button>
        <button type="button" onClick={() => setZoom(ZOOM_MIN)} disabled={zoom === ZOOM_MIN}>
          {t(APD.planReset)}
        </button>
      </div>
      {/* Миқёси ҷорӣ ҳамчун матни ЗИНДА эълон мешавад, на ҳамчун
          `aria-valuenow`: он атрибут танҳо ба нақшҳои қимматдор
          (`slider`/`progressbar`) иҷозат аст ва дар `group` худи axe онро
          хатои сатҳи critical мешуморад. */}
      <p className="pub-visually-hidden" role="status" aria-live="polite">
        {t(APD.planTitle)} — {zoom}×
      </p>
      <div className="apd-plan-viewport" role="group" aria-labelledby={titleId} data-zoom={zoom}>
        <img
          src={plan.url}
          alt={plan.alt || title}
          loading="lazy"
          decoding="async"
          style={{ width: `${zoom * 100}%` }}
        />
      </div>
    </section>
  );
}
