"use client";

// Ҷузъҳои хурди такроршаванда барои модули «Воҳидҳо».
// Ҳеҷ матни корбар дар ин ҷо сахткод нашудааст — ҳама аз `t()` меояд.
//
// ҚАРОРДОДҲОИ DOM, ки тестҳо ва e2e ба онҳо такя мекунанд ва ИВАЗ НАМЕШАВАНД:
//  * `DefinitionGrid`: `<div><div class="muted">ном</div><div>қимат</div></div>`
//    (`definitionValue()` дар e2e `following-sibling::div[1]`-ро мегирад);
//  * `StatusBadge`: синфи `cell st-<status>` ва ТАНҲО матни ҳолат
//    (`unit-status.spec.ts` `.st-*` → `toHaveText(label)`);
//  * `Section`: `<section>` бо `<h2>` (тестҳо `closest("section")` мекунанд);
//  * `Modal`: `role="dialog"` + `aria-label`.

import React from "react";
import { statusLabel } from "@buildhub/i18n";
import type { UnitStatus } from "@buildhub/types";
import {
  IconClose,
  IconError,
  bhColors,
  bhFont,
  bhRadius,
  bhShadow,
  useBhUiStyles,
} from "@buildhub/ui";
import { useCoreSharedStyles } from "../coreStyles";
import { useUnitLocale } from "./unitI18n";

/** Бахши саҳифа — панели сафед бо сарлавҳаи 15px ва мазмун. */
export function Section({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  /** Амалҳо дар тарафи рост аз сарлавҳа (истинод, тугма). */
  actions?: React.ReactNode;
}) {
  return (
    <section
      className="stack"
      style={{
        gap: 12,
        padding: "16px 18px",
        border: `1px solid ${bhColors.border}`,
        borderRadius: bhRadius.lg,
        background: bhColors.surface,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <h2 style={{ fontSize: bhFont.size.cardTitle, margin: 0, fontWeight: 600 }}>{title}</h2>
        {actions ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Корти метрикӣ — синфҳои `.card/.k/.v` НИГОҲ ДОШТА мешаванд: `unit-price.spec.ts`
 * пешнамоишро маҳз бо `.card` меёбад. Шакл аз `globals.css` меояд; ин ҷо танҳо
 * тасмаи 3px-и чап илова мешавад.
 */
export function Card({ k, v, tone }: { k: string; v: string; tone?: "accent" | "neutral" }) {
  return (
    <div
      className="card"
      style={{
        borderLeft: `3px solid ${tone === "neutral" ? bhColors.borderStrong : bhColors.accent}`,
      }}
    >
      <div className="k">{k}</div>
      <div className="v">{v}</div>
    </div>
  );
}

/** Ҷуфти «ном — қимат» дар шабакаи мутобиқшаванда. */
export function DefinitionGrid({ rows }: { rows: Array<[string, string]> }) {
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
        gap: "12px 16px",
      }}
    >
      {rows.map(([label, value]) => (
        <div key={label} style={{ minWidth: 0 }}>
          <div
            className="muted"
            style={{
              fontSize: 12,
              fontWeight: 600,
              letterSpacing: "0.02em",
              marginBottom: 2,
            }}
          >
            {label}
          </div>
          <div style={{ fontSize: 14, color: bhColors.text, overflowWrap: "anywhere" }}>
            {value}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Плейти ҳолати воҳид. Ранг аз `.st-*`-и `globals.css` (қулфи контраст), шакл —
 * росткунҷаи радиуси 4. Матн ҳамеша ҳаст (§28).
 */
export function StatusBadge({ status }: { status: UnitStatus | string }) {
  const { locale } = useUnitLocale();
  return (
    <span
      className={`cell st-${status}`}
      style={{
        display: "inline-flex",
        alignItems: "center",
        minWidth: 0,
        padding: "1px 8px",
        borderRadius: bhRadius.sm,
        fontSize: 12,
        fontWeight: 600,
        lineHeight: "18px",
        letterSpacing: "0.01em",
        whiteSpace: "nowrap",
      }}
    >
      {statusLabel(locale, status)}
    </span>
  );
}

export interface LabeledFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}

/** Тамға (13px/600) + назорат + изоҳи 12px. */
export function LabeledField({ label, htmlFor, hint, children }: LabeledFieldProps) {
  return (
    <div style={{ minWidth: 180, flex: "1 1 180px" }}>
      <label
        style={{
          display: "block",
          fontSize: 13,
          fontWeight: 600,
          color: bhColors.textStrong,
          lineHeight: "18px",
          marginBottom: 6,
        }}
        htmlFor={htmlFor}
      >
        {label}
      </label>
      {children}
      {hint ? (
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
          {hint}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Хатои сатҳи саҳифа — панел бо тасмаи 3px-и сурх. Синфи `.error` ва
 * `role="alert"` ҳатмианд: e2e хаторо бо `.error` меёбад, screen reader — бо alert.
 */
export function ErrorBanner({ message }: { message: string | null | undefined }) {
  const error = message;
  if (!error) return null;
  return (
    <div
      role="alert"
      className="error"
      style={{
        display: "flex",
        gap: 10,
        alignItems: "flex-start",
        padding: "12px 14px",
        border: `1px solid ${bhColors.border}`,
        borderLeft: `3px solid ${bhColors.danger}`,
        borderRadius: bhRadius.lg,
        background: bhColors.surface,
        fontSize: 13,
        fontWeight: 600,
      }}
    >
      <IconError size={18} style={{ flex: "0 0 auto", marginTop: 1 }} />
      <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{error}</span>
    </div>
  );
}

/** Скелети боркунӣ — матни «Боркунӣ...» барои screen reader ва тестҳо мемонад. */
export function LoadingBlock({ rows = 3 }: { rows?: number }) {
  useCoreSharedStyles();
  const { t } = useUnitLocale();
  const widths = ["42%", "72%", "58%", "64%", "36%"];
  return (
    <div role="status" aria-live="polite" className="stack" style={{ gap: 10 }}>
      {Array.from({ length: rows }, (_, index) => (
        <span
          key={index}
          className="bhcore-skeleton"
          aria-hidden="true"
          style={{ height: 14, width: widths[index % widths.length] }}
        />
      ))}
      <span className="muted" style={{ fontSize: 12 }}>
        {t("common.loading")}
      </span>
    </div>
  );
}

/** Диалоги оддии модалӣ (бе кутубхонаи беруна). */
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useBhUiStyles();
  const { t } = useUnitLocale();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        background: bhColors.overlay,
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 40,
      }}
    >
      <div
        className="stack"
        style={{
          background: bhColors.surface,
          border: `1px solid ${bhColors.border}`,
          borderRadius: bhRadius.xl,
          boxShadow: bhShadow.lg,
          padding: 22,
          width: "min(560px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <h2 style={{ fontSize: bhFont.size.sectionTitle, margin: 0 }}>{title}</h2>
          <button
            type="button"
            className="bh-btn"
            data-variant="ghost"
            data-size="sm"
            onClick={onClose}
            aria-label={t("common.close")}
          >
            <IconClose size={16} />
            {t("common.close")}
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Ҷадвали хатоҳои сатр (bulk/import) — қимати хом ҳамчун JSON нишон дода мешавад. */
export function ErrorCell({ errors }: { errors: Record<string, unknown> | null }) {
  const { t } = useUnitLocale();
  if (!errors) return <span className="muted">{t("units.common.notSet")}</span>;
  return (
    <code
      style={{
        display: "inline-block",
        maxWidth: "100%",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
        color: bhColors.danger,
        background: bhColors.dangerSoft,
      }}
    >
      {JSON.stringify(errors)}
    </code>
  );
}
