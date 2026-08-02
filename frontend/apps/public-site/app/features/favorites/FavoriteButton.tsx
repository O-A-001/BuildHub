"use client";

// Тугмаи «ба дилхоҳҳо».
//
// ҶОЙГИРШАВӢ: тугма ҚАСДАН компоненти мустақил аст, зеро корти каталог
// (`app/features/apartments/ApartmentCard.tsx`) ва саҳифаи тафсилот файлҳои
// agent-и дигаранд. Васлкунӣ дар `needs_from_orchestrator` гузориш шудааст.
//
// ДАСТРАСӢ:
//   * `aria-pressed` ҳолати ду вазъиятаро мефаҳмонад (на матни иваз мешаванда
//     танҳо) — хонандаи экран «пахшшуда/пахшнашуда»-ро худаш мегӯяд;
//   * номи дастрас ҳатман номи квартираро дар бар мегирад, вагарна дар рӯйхати
//     20 тугма ҳама якхела «Дилхоҳ» садо медоданд;
//   * вақте ҳад пур аст, тугма `aria-disabled` мешавад, вале FOCUS-ро нигоҳ
//     медорад ва сабабро дар минтақаи `role="status"` мегӯяд — тугмаи
//     `disabled`-и оддӣ ба клавиатура намерасид ва сабаб номаълум мемонд.

import { useCallback, useState } from "react";

import { useTenant } from "../../components/TenantProvider";

import { FAV } from "./messages";
import type { Translate } from "./format";
import { useFavorites } from "./useSelection";

export interface FavoriteButtonProps {
  /** Slug-и оммавии квартира (`slug`-и корти каталог). */
  apartmentId: string;
  /** Номи квартира барои номи дастраси тугма. */
  title: string;
  /** Тарҷумон; пешфарз — тарҷумони tenant. */
  t?: Translate;
  className?: string;
  /** Нишон додани матн дар паҳлӯи аломат (дар корт танҳо аломат мемонад). */
  showLabel?: boolean;
}

export function FavoriteButton({
  apartmentId,
  title,
  t: translateProp,
  className,
  showLabel = false,
}: FavoriteButtonProps) {
  const tenant = useTenant();
  const t = translateProp ?? tenant.t;
  const favorites = useFavorites();
  const [notice, setNotice] = useState("");

  const active = favorites.has(apartmentId);
  const blocked = !active && favorites.isFull;
  const label = t(active ? FAV.remove : FAV.add);

  const onClick = useCallback(() => {
    const result = favorites.toggle(apartmentId);
    setNotice(result === "limit" ? t(FAV.limitReached) : "");
  }, [favorites, apartmentId, t]);

  // Slug-и холӣ (маълумоти вайрони API) — тугма тамоман render намешавад,
  // вагарна корбар тугмаи бекора мегирифт.
  if (apartmentId === "") return null;

  return (
    <span className={`fav-button-wrap${className ? ` ${className}` : ""}`}>
      <button
        type="button"
        className="fav-button"
        aria-pressed={active}
        aria-disabled={blocked || undefined}
        data-active={active ? "true" : "false"}
        data-apartment-id={apartmentId}
        onClick={onClick}
      >
        <span aria-hidden="true" className="fav-button-glyph">
          {active ? "★" : "☆"}
        </span>
        {showLabel ? <span className="fav-button-label">{label}</span> : null}
        <span className="pub-visually-hidden">
          {showLabel ? "" : label} — {title}
        </span>
      </button>
      <span role="status" className="pub-visually-hidden">
        {notice}
      </span>
    </span>
  );
}
