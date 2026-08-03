"use client";

// Харитаи офисҳо — компоненти харитаи Phase 4.8-ро REUSE мекунад (Phase 4.13).
//
// ЧАРО ҲЕҶ ХАРИТАИ НАВ СОХТА НАМЕШАВАД. `../map/MapCanvas` аллакай ҳамаи
// кори вазнинро мекунад: проексия, кластеркунӣ, навигатсияи клавиатурӣ
// (тирчаҳо/Home/End), `aria-label`-и ҳар маркер ва набудани ҳар гуна
// dependency-и беруна. Нусхаи дуюм маънои ду рафтори дастрасӣ ва ду ҷои
// ислоҳи ҳар камбудиро медошт.
//
// Кори ин файл ТАНҲО мутобиқсозии шакл аст: `PublicOffice` → `OfficeLocation`-и
// қарордоди `/locations/`. Офиси бе координати ОММАВӢ (профилаш `show_map`-ро
// хомӯш кардааст) ба харита УМУМАН намеафтад — ҳамон қоидаи 4.8: маркери
// «тахминӣ» сохта намешавад.

import { useMemo, useState } from "react";
import { translate, type Locale } from "@buildhub/i18n";

import { MapCanvas } from "../map/MapCanvas";
import type { MapLocation, OfficeLocation } from "../map/types";
import type { PublicOffice } from "./types";
import { resolveTranslate } from "./messages";

export interface OfficeMapProps {
  offices: readonly PublicOffice[];
  /**
   * Локали ҷорӣ — ягона қимате, ки аз сарҳади сервер→клиент мегузарад.
   *
   * *** ЧАРО ТАРҶУМОНҲО PROP НЕСТАНД ***
   * Ин компонент клиентист, вале волидаш (`OfficesView`) серверист. Функсия
   * серияликунонида намешавад: гузаронидани `t`/`mapT` render-и RSC-ро бо
   * «Functions cannot be passed directly to Client Components» мешикаст ва
   * саҳифаҳои `/offices` ва `/contact`-и офиси харитадор 500 медоданд.
   */
  locale: Locale;
}

/** `PublicOffice` → маркери қарордоди харита. */
export function toMapLocation(office: PublicOffice): OfficeLocation | null {
  if (office.lat === null || office.lng === null || !office.map_url || !office.geo_uri) {
    return null;
  }
  return {
    kind: "office",
    key: office.key,
    title: office.title,
    address: office.address,
    lat: office.lat,
    lng: office.lng,
    phone: office.phones[0] ?? null,
    email: office.emails[0] ?? null,
    map_url: office.map_url,
    geo_uri: office.geo_uri,
  };
}

export function OfficeMap({ offices, locale }: OfficeMapProps) {
  // `mapT` маҳз ҳамон тарҷумони мустақими луғати 4.8 аст, ки саҳифаҳо
  // мегузарониданд; `t` калидҳои `public.contact.*`-ро бо фолбэки маҳаллӣ
  // ҳал мекунад.
  const mapT = useMemo(() => (key: string) => translate(locale, key), [locale]);
  const t = useMemo(() => resolveTranslate(locale), [locale]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const locations: MapLocation[] = useMemo(
    () => offices.map(toMapLocation).filter((row): row is OfficeLocation => row !== null),
    [offices],
  );

  // Ҳеҷ офиси координатдор нест — харита ҷои холӣ намегирад ва рӯйхати
  // матнии зерин ягона манбаи маълумот мемонад.
  if (locations.length === 0) return null;

  return (
    <div className="pub-office-map">
      <MapCanvas
        locations={locations}
        t={mapT}
        selectedKey={selectedKey}
        onSelect={(key) => setSelectedKey(key)}
      />
      {/* Ҳамон матни огоҳии 4.8: маркер нуқтаи тахминист, на суроғаи ҳуқуқӣ.
          Он ҳам дар харита ва ҳам дар рӯйхат хондашаванда мемонад. */}
      <p className="pub-office-hint" id="pubmap-keyboard-hint">
        {t("public.map.a11y.keyboardHint")}
      </p>
    </div>
  );
}

export default OfficeMap;
