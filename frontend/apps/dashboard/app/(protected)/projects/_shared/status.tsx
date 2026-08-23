"use client";

// Нишондиҳандаи ҳолат.
//
// ДАСТРАСӢ: ҳолат ҲЕҶ ГОҲ танҳо бо ранг нишон дода намешавад — ҳамеша матни
// тарҷумашуда ҳамроҳ меояд (WCAG 1.4.1 «Use of Colour»). Ранг танҳо кӯмаки
// иловагист ва аз оҳангҳои ягонаи `BH_TONES` меояд — на аз палитраи маҳаллӣ.

import { statusLabel } from "@buildhub/i18n";
import { Badge, bhToneFromMap, type BhTone } from "@buildhub/ui";
import { useT } from "../../../components/i18nExtra";

export type StatusKind = "project" | "building" | "unit";

/** Оҳанги ҳолати объект — ҳамон маънои рангҳои `.st-*`-и `globals.css`. */
export const UNIT_STATUS_TONES: Readonly<Record<string, BhTone>> = {
  draft: "neutral",
  available: "success",
  reserved: "warning",
  booked: "info",
  sold: "danger",
  blocked: "accent",
  not_for_sale: "muted",
  cancelled: "muted",
  archived: "muted",
};

export const PROJECT_STATUS_TONES: Readonly<Record<string, BhTone>> = {
  draft: "neutral",
  planned: "info",
  active: "success",
  paused: "warning",
  completed: "info",
  archived: "muted",
  cancelled: "danger",
};

export const BUILDING_STATUS_TONES: Readonly<Record<string, BhTone>> = {
  draft: "neutral",
  planned: "info",
  under_construction: "warning",
  completed: "info",
  commissioned: "success",
  paused: "warning",
  archived: "muted",
  cancelled: "danger",
};

/** Оҳанги ҳолат аз рӯи навъи объект; коди ношинос → `neutral`. */
export function statusTone(kind: StatusKind, status: string): BhTone {
  if (kind === "project") return bhToneFromMap(PROJECT_STATUS_TONES, status, "neutral");
  if (kind === "building") return bhToneFromMap(BUILDING_STATUS_TONES, status, "neutral");
  return bhToneFromMap(UNIT_STATUS_TONES, status, "neutral");
}

/** Калиди тарҷумаи ҳолат вобаста ба навъи объект. */
export function useStatusLabel(): (kind: StatusKind, status: string) => string {
  const { t, locale } = useT();
  return (kind, status) => {
    if (kind === "project") return t(`projectStatus.${status}`);
    if (kind === "building") return t(`buildingStatus.${status}`);
    return statusLabel(locale, status);
  };
}

export function StatusBadge({ kind, status }: { kind: StatusKind; status: string }) {
  const label = useStatusLabel()(kind, status);
  return <Badge tone={statusTone(kind, status)}>{label}</Badge>;
}
