"use client";

// Тугмаи «ба муқоиса».
//
// Ҳамон қоидаҳои дастрасии `FavoriteButton`: `aria-pressed`, номи дастраси
// беназир, ва ҳангоми пур будани ҳад — `aria-disabled` + сабаб дар
// `role="status"` (тугмаи `disabled` аз клавиатура ноаён мешуд).

import { useCallback, useState } from "react";

import { useTenant } from "../../components/TenantProvider";
import type { Translate } from "../favorites/format";
import { FAV } from "../favorites/messages";
import { useCompare } from "../favorites/useSelection";

export interface CompareButtonProps {
  /** Slug-и оммавии квартира. */
  apartmentId: string;
  title: string;
  t?: Translate;
  className?: string;
  showLabel?: boolean;
}

export function CompareButton({
  apartmentId,
  title,
  t: translateProp,
  className,
  showLabel = false,
}: CompareButtonProps) {
  const tenant = useTenant();
  const t = translateProp ?? tenant.t;
  const compare = useCompare();
  const [notice, setNotice] = useState("");

  const active = compare.has(apartmentId);
  const blocked = !active && compare.isFull;
  const label = t(active ? FAV.compareRemove : FAV.compareAdd);

  const onClick = useCallback(() => {
    const result = compare.toggle(apartmentId);
    setNotice(result === "limit" ? t(FAV.compareLimit) : "");
  }, [compare, apartmentId, t]);

  if (apartmentId === "") return null;

  return (
    <span className={`cmp-button-wrap${className ? ` ${className}` : ""}`}>
      <button
        type="button"
        className="cmp-button"
        aria-pressed={active}
        aria-disabled={blocked || undefined}
        data-active={active ? "true" : "false"}
        data-apartment-id={apartmentId}
        onClick={onClick}
      >
        <span aria-hidden="true" className="cmp-button-glyph">
          ⇄
        </span>
        {showLabel ? <span className="cmp-button-label">{label}</span> : null}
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
