"use client";

// Нишондиҳандаи ҳолат.
//
// ДАСТРАСӢ: ҳолат ҲЕҶ ГОҲ танҳо бо ранг нишон дода намешавад — ҳамеша матни
// тарҷумашуда ҳамроҳ меояд (WCAG 1.4.1 «Use of Colour»). Ранг танҳо кӯмаки
// иловагист.

import { statusLabel } from "@buildhub/i18n";
import { useT } from "../../../components/i18nExtra";

export type StatusKind = "project" | "building" | "unit";

interface Palette {
  bg: string;
  fg: string;
}

const NEUTRAL: Palette = { bg: "#e2e8f0", fg: "#0f172a" };

/** Рангҳои ҳолати объект (ҳамон палитраи `globals.css`). */
export const UNIT_STATUS_PALETTE: Record<string, Palette> = {
  draft: { bg: "#94a3b8", fg: "#0f172a" },
  available: { bg: "#16a34a", fg: "#ffffff" },
  reserved: { bg: "#f59e0b", fg: "#0f172a" },
  booked: { bg: "#2563eb", fg: "#ffffff" },
  sold: { bg: "#dc2626", fg: "#ffffff" },
  blocked: { bg: "#7c3aed", fg: "#ffffff" },
  not_for_sale: { bg: "#475569", fg: "#ffffff" },
  cancelled: { bg: "#a16207", fg: "#ffffff" },
  archived: { bg: "#cbd5e1", fg: "#0f172a" },
};

const PROJECT_STATUS_PALETTE: Record<string, Palette> = {
  draft: { bg: "#94a3b8", fg: "#0f172a" },
  planned: { bg: "#0ea5e9", fg: "#ffffff" },
  active: { bg: "#16a34a", fg: "#ffffff" },
  paused: { bg: "#f59e0b", fg: "#0f172a" },
  completed: { bg: "#2563eb", fg: "#ffffff" },
  archived: { bg: "#cbd5e1", fg: "#0f172a" },
  cancelled: { bg: "#dc2626", fg: "#ffffff" },
};

const BUILDING_STATUS_PALETTE: Record<string, Palette> = {
  draft: { bg: "#94a3b8", fg: "#0f172a" },
  planned: { bg: "#0ea5e9", fg: "#ffffff" },
  under_construction: { bg: "#f59e0b", fg: "#0f172a" },
  completed: { bg: "#2563eb", fg: "#ffffff" },
  commissioned: { bg: "#16a34a", fg: "#ffffff" },
  paused: { bg: "#a16207", fg: "#ffffff" },
  archived: { bg: "#cbd5e1", fg: "#0f172a" },
  cancelled: { bg: "#dc2626", fg: "#ffffff" },
};

export function unitStatusPalette(status: string): Palette {
  return UNIT_STATUS_PALETTE[status] ?? NEUTRAL;
}

function paletteFor(kind: StatusKind, status: string): Palette {
  if (kind === "project") return PROJECT_STATUS_PALETTE[status] ?? NEUTRAL;
  if (kind === "building") return BUILDING_STATUS_PALETTE[status] ?? NEUTRAL;
  return unitStatusPalette(status);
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

export function StatusBadge({ kind, status }: { kind: StatusKind, status: string }) {
  const label = useStatusLabel()(kind, status);
  const palette = paletteFor(kind, status);
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        background: palette.bg,
        color: palette.fg,
      }}
    >
      {label}
    </span>
  );
}
