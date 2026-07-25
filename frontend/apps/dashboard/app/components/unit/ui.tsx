"use client";

// Ҷузъҳои хурди такроршаванда барои модули «Воҳидҳо».
// Ҳеҷ матни корбар дар ин ҷо сахткод нашудааст — ҳама аз `t()` меояд.

import React from "react";
import { statusLabel } from "@buildhub/i18n";
import type { UnitStatus } from "@buildhub/types";
import { useUnitLocale } from "./unitI18n";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="stack" style={{ gap: 8 }}>
      <h2 style={{ fontSize: 16, margin: 0 }}>{title}</h2>
      {children}
    </section>
  );
}

export function Card({ k, v }: { k: string; v: string }) {
  return (
    <div className="card">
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
        gap: 10,
      }}
    >
      {rows.map(([label, value]) => (
        <div key={label}>
          <div className="muted" style={{ fontSize: 12 }}>
            {label}
          </div>
          <div>{value}</div>
        </div>
      ))}
    </div>
  );
}

export function StatusBadge({ status }: { status: UnitStatus | string }) {
  const { locale } = useUnitLocale();
  return (
    <span
      className={`cell st-${status}`}
      style={{ display: "inline-block", minWidth: 0, padding: "2px 8px" }}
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

export function LabeledField({ label, htmlFor, hint, children }: LabeledFieldProps) {
  return (
    <div style={{ minWidth: 180, flex: "1 1 180px" }}>
      <label className="muted" style={{ fontSize: 12, display: "block" }} htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint ? (
        <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
          {hint}
        </div>
      ) : null}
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
  const { t } = useUnitLocale();
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15,23,42,0.35)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 40,
      }}
    >
      <div
        className="stack"
        style={{
          background: "#fff",
          borderRadius: 12,
          padding: 20,
          width: "min(560px, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
        }}
      >
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ fontSize: 16, margin: 0 }}>{title}</h2>
          <button type="button" onClick={onClose}>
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
  return <span className="error">{JSON.stringify(errors)}</span>;
}
